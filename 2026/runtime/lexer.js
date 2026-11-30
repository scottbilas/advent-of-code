// Perl lexer. Perl can't be tokenized without knowing whether a term or an
// operator comes next ("/" divides or starts a regex, "<" compares or reads a
// line), so the lexer tracks that itself from the previous token.

export class PerlError extends Error {
  constructor(msg, line) {
    super(line ? `${msg} at line ${line}` : msg);
    this.line = line;
  }
}

// Longest first.
const OPS = [
  '<=>', '**=', '||=', '&&=', '//=', '...',
  '->', '++', '--', '**', '=~', '!~', '==', '!=', '<=', '>=', '&&', '||', '//',
  '..', '+=', '-=', '*=', '/=', '.=', '%=', 'x=', '<<', '>>', '=>',
  '+', '-', '*', '/', '%', '.', '<', '>', '=', '!', '~', '\\', '?', ':',
  ',', ';', '(', ')', '[', ']', '{', '}', '&', '|', '^',
];

const WORD = /[A-Za-z_]\w*(?:::\w+)*/y;

export function lex(src) {
  const toks = [];
  let i = 0, line = 1;
  let expectTerm = true;

  const push = (type, value, extra) => {
    toks.push({ type, value, line, ...extra });
    // After a value, an operator is expected; after anything else, a term.
    expectTerm = !(type === 'num' || type === 'str' || type === 'var' ||
      (type === 'op' && (value === ')' || value === ']')));
  };

  // Read a delimited body starting at src[i] (the opening delimiter).
  const delimited = () => {
    const open = src[i];
    const close = { '(': ')', '[': ']', '{': '}', '<': '>' }[open] ?? open;
    let depth = 1, s = '';
    i++;
    while (i < src.length) {
      const c = src[i];
      if (c === '\\' && i + 1 < src.length) { s += c + src[i + 1]; i += 2; continue; }
      if (c === '\n') line++;
      if (c === close && open !== close && --depth === 0) break;
      if (c === close && open === close) break;
      if (c === open && open !== close) depth++;
      s += c; i++;
    }
    if (i >= src.length) throw new PerlError(`unterminated ${open}...${close}`, line);
    i++;
    return s;
  };
  const flags = () => { const m = /[a-z]*/y; m.lastIndex = i; const f = m.exec(src)[0]; i += f.length; return f; };

  while (i < src.length) {
    const c = src[i];

    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }

    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? '') && expectTerm)) {
      const m = /0x[\da-fA-F_]+|0b[01_]+|(?:\d[\d_]*)?(?:\.(?!\.)[\d_]*)?(?:[eE][+-]?\d+)?/y;
      m.lastIndex = i;
      const t = m.exec(src)[0];
      i += t.length;
      const clean = t.replace(/_/g, '');
      push('num', clean.startsWith('0x') ? parseInt(clean, 16) : clean.startsWith('0b') ? parseInt(clean.slice(2), 2) : Number(clean));
      continue;
    }

    if (c === '$') {
      const m = /\$(?:([A-Za-z_]\w*(?:::\w+)*)|(\d+)|([&`'+!@\/\\,;.0_]))/y;
      m.lastIndex = i;
      const r = m.exec(src);
      if (!r) throw new PerlError(`unsupported variable syntax near "${src.slice(i, i + 10)}"`, line);
      i += r[0].length;
      push('var', r[1] ?? r[2] ?? r[3], { sigil: '$' });
      continue;
    }

    if ((c === '@' || (c === '%' && expectTerm)) && /[\w{$:]/.test(src[i + 1] ?? ''))
      throw new PerlError(`unsupported ${c === '@' ? 'array' : 'hash'} variable`, line);

    if (c === "'") { push('str', delimited(), { interp: false }); continue; }
    if (c === '"') { push('str', delimited(), { interp: true }); continue; }

    if (expectTerm && c === '/') { const re = delimited(); push('regex', re, { flags: flags() }); continue; }
    if (expectTerm && c === '<') {
      const m = /<(\$?\w*)>/y;
      m.lastIndex = i;
      const r = m.exec(src);
      if (r) { i += r[0].length; push('readline', r[1]); continue; }
    }

    WORD.lastIndex = i;
    const w = WORD.exec(src);
    if (w) {
      const word = w[0];
      i += word.length;
      if (word === 'm' && /[^\w\s,;=)]/.test(src[i] ?? '')) {
        const re = delimited(); push('regex', re, { flags: flags() }); continue;
      }
      push('ident', word);
      // Named operators take a term next ("say /x/" vs "$a / $b").
      expectTerm = true;
      continue;
    }

    const op = OPS.find(o => src.startsWith(o, i));
    if (op) { i += op.length; push('op', op); continue; }

    throw new PerlError(`unexpected character "${c}"`, line);
  }
  toks.push({ type: 'eof', line });
  return toks;
}
