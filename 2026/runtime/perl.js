// A Perl interpreter, grown one AoC day at a time. One plain script so it runs
// from file:// in a browser (window.Perl) and via require() in Node.
//
//   Perl.run(source, { input, write, taps }) -> stdout
//   taps.write(name, value, line): every scalar assignment ("$x") and whole
//   array assignment ("@x", with a copy of the array).
//
// Anything not implemented throws PerlError("unsupported ...").

(function perlRuntime(root) {
'use strict';

class PerlError extends Error {
  constructor(msg, line) {
    super(line ? `${msg} at line ${line}` : msg);
    this.line = line;
  }
}

// ============================================================================
// Lexer. Perl can't be tokenized without knowing whether a term or an
// operator comes next ("/" divides or starts a regex, "<" compares or reads a
// line), so the lexer tracks that from the previous token.
// ============================================================================

const OPS = [ // longest first
  '<=>', '**=', '||=', '&&=', '//=', '...',
  '->', '++', '--', '**', '=~', '!~', '==', '!=', '<=', '>=', '&&', '||', '//',
  '..', '+=', '-=', '*=', '/=', '.=', '%=', 'x=', '<<', '>>', '=>',
  '+', '-', '*', '/', '%', '.', '<', '>', '=', '!', '~', '\\', '?', ':',
  ',', ';', '(', ')', '[', ']', '{', '}', '&', '|', '^',
];
const WORD = /[A-Za-z_]\w*(?:::\w+)*/y;

function lex(src) {
  const toks = [];
  let i = 0, line = 1, expectTerm = true, space = false;

  const push = (type, value, extra) => {
    toks.push({ type, value, line, space, ...extra });
    space = false;
    expectTerm = !(type === 'num' || type === 'str' || type === 'var' ||
      (type === 'op' && (value === ')' || value === ']' || value === '}')));
  };

  const delimited = () => {
    const open = src[i];
    const close = { '(': ')', '[': ']', '{': '}', '<': '>' }[open] ?? open;
    let depth = 1, s = '';
    i++;
    while (i < src.length) {
      const c = src[i];
      if (c === '\\' && i + 1 < src.length) { s += c + src[i + 1]; i += 2; continue; }
      if (c === '\n') line++;
      if (c === close && (open === close || --depth === 0)) break;
      if (c === open && open !== close) depth++;
      s += c; i++;
    }
    if (i >= src.length) throw new PerlError(`unterminated ${open}...${close}`, line);
    i++;
    return s;
  };
  const flags = () => { const m = /[a-z]*/y; m.lastIndex = i; const f = m.exec(src)[0]; i += f.length; return f; };
  const at = re => { re.lastIndex = i; return re.exec(src); };

  while (i < src.length) {
    const c = src[i];

    if (c === '\n') { line++; i++; space = true; continue; }
    if (/\s/.test(c)) { i++; space = true; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }

    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? '') && expectTerm)) {
      const t = at(/0x[\da-fA-F_]+|0b[01_]+|(?:\d[\d_]*)?(?:\.(?!\.)[\d_]*)?(?:[eE][+-]?\d+)?/y)[0];
      i += t.length;
      const clean = t.replace(/_/g, '');
      push('num', clean.startsWith('0x') ? parseInt(clean, 16) : clean.startsWith('0b') ? parseInt(clean.slice(2), 2) : Number(clean));
      continue;
    }

    if (c === '$') {
      let r = at(/\$#(\w+)/y);
      if (r) { i += r[0].length; push('var', r[1], { sigil: '$#' }); continue; }
      if (at(/\$#[{$]/y)) { i += 2; push('cast', '$#'); continue; } // $#{expr} and $#$ref
      r = at(/\$(?:([A-Za-z_]\w*(?:::\w+)*)|(\d+)|([&`'+!@\/\\,;.0_]))/y);
      if (!r) throw new PerlError(`unsupported variable syntax near "${src.slice(i, i + 10)}"`, line);
      i += r[0].length;
      push('var', r[1] ?? r[2] ?? r[3], { sigil: '$' });
      continue;
    }
    if (c === '@') { // Perl has no binary @
      if (src[i + 1] === '$' || src[i + 1] === '{') { i++; push('cast', '@'); continue; } // @$ref, @{expr}: lexed next
      const r = at(/@([A-Za-z_]\w*(?:::\w+)*|_)/y);
      if (r) { i += r[0].length; push('var', r[1], { sigil: '@' }); continue; }
    }
    if (c === '%' && expectTerm) {
      const r = at(/%([A-Za-z_]\w*)/y);
      if (r) { i += r[0].length; push('var', r[1], { sigil: '%' }); continue; }
    }

    if (c === "'") { push('str', delimited(), { interp: false }); continue; }
    if (c === '"') { push('str', delimited(), { interp: true }); continue; }

    if (expectTerm && c === '/') { const re = delimited(); push('regex', re, { flags: flags() }); continue; }
    if (expectTerm && c === '<') {
      const r = at(/<(\$?\w*)>/y);
      if (r) { i += r[0].length; push('readline', r[1]); continue; }
    }

    const w = at(WORD);
    if (w) {
      const word = w[0];
      i += word.length;
      if (word === 'm' && /[^\w\s,;=)}]/.test(src[i] ?? '')) { const re = delimited(); push('regex', re, { flags: flags() }); continue; }
      if (word === 's' && /[^\w\s,;=)}]/.test(src[i] ?? '')) {
        const open = src[i];
        const pat = delimited();
        if ('([{<'.includes(open)) while (/\s/.test(src[i] ?? '')) i++;
        else i--; // the middle delimiter also opens the replacement
        const repl = delimited();
        push('subst', pat, { repl, flags: flags() });
        continue;
      }
      if (word === 'qw' && /[^\w\s,;=)}]/.test(src[i] ?? '')) {
        push('qw', delimited().split(/\s+/).filter(Boolean));
        expectTerm = false;
        continue;
      }
      push('ident', word);
      expectTerm = true; // named operators take a term next ("say /x/" vs "$a / $b")
      continue;
    }

    const op = OPS.find(o => src.startsWith(o, i));
    if (op) { i += op.length; push('op', op); continue; }

    throw new PerlError(`unexpected character "${c}"`, line);
  }
  toks.push({ type: 'eof', line });
  return toks;
}

// ============================================================================
// Parser: tokens -> AST, by precedence climbing over perlop's table.
// ============================================================================

// [left, right] binding power; right-associative operators have right < left.
const BINARY = {
  'or': [10, 11], 'xor': [10, 11],
  'and': [20, 21],
  ',': [40, 41], '=>': [40, 41],
  '=': [51, 50], '+=': [51, 50], '-=': [51, 50], '*=': [51, 50], '/=': [51, 50],
  '.=': [51, 50], '%=': [51, 50], 'x=': [51, 50], '**=': [51, 50],
  '||=': [51, 50], '&&=': [51, 50], '//=': [51, 50],
  '?': [61, 60],
  '..': [70, 71], '...': [70, 71],
  '||': [80, 81], '//': [80, 81],
  '&&': [90, 91],
  '|': [100, 101], '^': [100, 101],
  '&': [110, 111],
  '==': [120, 121], '!=': [120, 121], '<=>': [120, 121], 'eq': [120, 121], 'ne': [120, 121], 'cmp': [120, 121],
  '<': [130, 131], '>': [130, 131], '<=': [130, 131], '>=': [130, 131],
  'lt': [130, 131], 'gt': [130, 131], 'le': [130, 131], 'ge': [130, 131],
  // named unary operators: 140
  '<<': [150, 151], '>>': [150, 151],
  '+': [160, 161], '-': [160, 161], '.': [160, 161],
  '*': [170, 171], '/': [170, 171], '%': [170, 171], 'x': [170, 171],
  '=~': [180, 181], '!~': [180, 181],
  // unary ! ~ \ - +: 190
  '**': [201, 200],
};
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '.=', '%=', 'x=', '**=', '||=', '&&=', '//=']);
const NAMED_UNARY_BP = 141, UNARY_BP = 190, LIST_OP_BP = 31;
const WORD_OPS = new Set(['or', 'xor', 'and', 'not', 'eq', 'ne', 'cmp', 'lt', 'gt', 'le', 'ge', 'x']);
const opText = t => (t.type === 'op' || (t.type === 'ident' && WORD_OPS.has(t.value))) ? t.value : null;
const NAMED_UNARY = new Set(['int', 'abs', 'defined', 'delete', 'exists', 'caller', 'scalar']);
const LAST = Symbol('last'); // thrown by `last`, caught by the innermost loop
class Return { constructor(value) { this.value = value; } } // thrown by `return`, caught by callSub
const NEXT = Symbol('next'); // thrown by `next`: ends this pass of the innermost loop
const LIST_OPS = new Set(['say', 'print', 'push', 'sort', 'map', 'grep', 'split', 'chomp', 'keys', 'min', 'shift', 'join', 'sprintf', 'sum0']);

function parse(src) {
  let toks = lex(src);
  let p = 0;
  const constants = new Map();
  const peek = () => toks[p];
  const next = () => toks[p++];
  const isOp = (v, t = peek()) => opText(t) === v;
  const expect = v => {
    const t = next();
    if (!isOp(v, t)) throw new PerlError(`expected "${v}" but found "${t.value ?? t.type}"`, t.line);
    return t;
  };
  const unsupported = (what, t = peek()) => { throw new PerlError(`unsupported ${what}`, t.line); };
  const endOfList = () => isOp(';') || isOp(')') || isOp('}') || isOp(']') || peek().type === 'eof' ||
    (peek().type === 'ident' && ['if', 'unless', 'while', 'until', 'for', 'foreach'].includes(peek().value));

  function statements(end) {
    const body = [];
    while (!end()) { const s = statement(); if (s) body.push(s); }
    return { type: 'block', body };
  }
  const program = () => statements(() => peek().type === 'eof');

  function block() {
    expect('{');
    const b = statements(() => {
      if (peek().type === 'eof') throw new PerlError('missing "}"', peek().line);
      return isOp('}');
    });
    next();
    return b;
  }

  function statement() {
    const t = peek();
    if (isOp(';')) { next(); return null; }
    if (t.type === 'ident') {
      if (/^[A-Z_][A-Z0-9_]*$/.test(t.value) && isOp(':', toks[p + 1])) { // LABEL: loop
        next(); next();
        return { ...statement(), label: t.value };
      }
      if (t.value === 'use'|| t.value === 'no') {
        next();
        const what = peek().type === 'num' || /^v\d+$/.test(peek().value) ? 'version' : peek().value;
        if (what === 'constant') { // use constant NAME => expr: the name stands for the expression
          next();
          const name = next().value;
          expect('=>');
          constants.set(name, expr(0));
          expect(';');
          return null;
        }
        // Pragmas that change meaning (integer, bigint, ...) must not be ignored silently.
        if (!['feature', 'strict', 'warnings', 'version', 'List::Util'].includes(what)) unsupported(`${t.value} ${what}`);
        while (!isOp(';')) next();
        next();
        return null;
      }
      if (t.value === 'sub' && toks[p + 1].type === 'ident') {
        next();
        const name = next().value;
        const params = [];
        if (isOp('(')) {
          next();
          while (!isOp(')')) {
            const v = next();
            if (v.type !== 'var' || v.sigil !== '$') unsupported('signature parameter', v);
            params.push(v.value);
            if (isOp(',')) next();
          }
          next();
        }
        return { type: 'sub', name, params, body: block(), line: t.line };
      }
      if (t.value === 'if' || t.value === 'unless') {
        next(); expect('(');
        const cond = expr();
        expect(')');
        return { type: 'if', cond, negate: t.value === 'unless', body: block(), line: t.line };
      }
      if (t.value === 'while') {
        next(); expect('(');
        let cond = expr();
        expect(')');
        if (cond.type === 'readline') // while (<>) means while (defined($_ = <>))
          cond = { type: 'call', name: 'defined', args: [{ type: 'assign', op: '=', target: { type: 'var', sigil: '$', name: '_' }, value: cond }], line: t.line };
        return { type: 'while', cond, body: block(), line: t.line };
      }
      if (t.value === 'for' || t.value === 'foreach') {
        next();
        const loopVar = peek().type === 'var' ? next() : null; // for $r (...) names the variable
        expect('(');
        const init = isOp(';') ? null : expr();
        if (isOp(';')) { // C-style: for (init; cond; step)
          next();
          const cond = isOp(';') ? null : expr();
          expect(';');
          const step = isOp(')') ? null : expr();
          expect(')');
          return { type: 'cfor', init, cond, step, body: block(), line: t.line };
        }
        expect(')');
        return { type: 'foreach', var: loopVar?.value ?? '_', list: init, body: block(), line: t.line };
      }
      if (t.value === 'do' && isOp('{', toks[p + 1])) { // do BLOCK runs once before its loop test
        next();
        const body = block();
        const m = next();
        if (m.type !== 'ident' || !['while', 'until'].includes(m.value)) unsupported('do BLOCK without while or until', m);
        const cond = expr();
        if (!isOp('}')) expect(';');
        return { type: 'dowhile', cond, negate: m.value === 'until', body, line: t.line };
      }
    }

    const e = expr();
    let s = { type: 'expr', expr: e, line: t.line };
    const m = peek();
    if (m.type === 'ident') {
      const body = { type: 'block', body: [s] };
      if (m.value === 'if' || m.value === 'unless') {
        next();
        s = { type: 'if', cond: expr(), negate: m.value === 'unless', body, line: m.line };
      } else if (m.value === 'for' || m.value === 'foreach') {
        next();
        s = { type: 'foreach', var: '_', list: expr(), body, line: m.line };
      } else if (m.value === 'until') {
        next();
        const cond = { type: 'unop', op: '!', e: expr(), line: m.line };
        s = { type: 'while', cond, body, line: m.line };
      } else if (m.value === 'while') {
        unsupported(`statement modifier "${m.value}"`, m);
      }
    }
    if (!isOp('}')) expect(';');
    return s;
  }

  function expr(minBp = 0) {
    let left = prefix();
    for (;;) {
      const t = peek();
      const op = opText(t);
      if (op === '++' || op === '--') { next(); left = { type: 'postfix', op, e: left, line: t.line }; continue; }
      if (op === '->' && isOp('(', toks[p + 1])) {
        next(); next();
        const args = isOp(')') ? [] : asList(expr(0)).items;
        expect(')');
        left = { type: 'callref', f: left, args, line: t.line };
        continue;
      }
      const bp = BINARY[op];
      if (!bp || bp[0] < minBp) break;
      next();
      if (op === ',' || op === '=>') {
        if (endOfList()) { left = asList(left); continue; } // trailing comma
        left = { type: 'list', items: [...asList(left).items, expr(bp[1])] };
        continue;
      }
      if (op === '?') {
        const then = expr(0);
        expect(':');
        left = { type: 'cond', cond: left, then, else: expr(bp[1]), line: t.line };
        continue;
      }
      const right = expr(bp[1]);
      left = ASSIGN.has(op)
        ? { type: 'assign', op, target: left, value: right, line: t.line }
        : { type: 'binop', op, l: left, r: right, line: t.line };
    }
    return left;
  }

  const asList = n => n.type === 'list' ? n : { type: 'list', items: [n] };

  function variable(t) {
    if (t.sigil === '$' && !peek().space && (isOp('[') || isOp('{'))) {
      const open = next().value;
      if (open === '[') {
        const index = expr(0);
        expect(']');
        return subscripts({ type: 'elem', name: t.value, index, line: t.line });
      }
      // $h{bareword} is the string "bareword"
      let key;
      if (peek().type === 'ident' && toks[p + 1].type === 'op' && toks[p + 1].value === '}') key = { type: 'str', value: next().value };
      else key = expr(0);
      expect('}');
      return subscripts({ type: 'helem', name: t.value, key, line: t.line });
    }
    return { type: 'var', sigil: t.sigil, name: t.value, line: t.line };
  }

  // $a[0][1] is $a[0]->[1] and $h{a}{b} is $h{a}->{b}: each further subscript goes into the
  // array or hash the element before it holds.
  function subscripts(n) {
    while ((isOp('[') || isOp('{')) && !peek().space) {
      if (next().value === '[') {
        const index = expr(0);
        expect(']');
        n = { type: 'relem', base: n, index, line: n.line };
      } else {
        const key = peek().type === 'ident' && isOp('}', toks[p + 1]) ? { type: 'str', value: next().value } : expr(0);
        expect('}');
        n = { type: 'hrelem', base: n, key, line: n.line };
      }
    }
    return n;
  }

  function prefix() {
    const t = next();
    switch (t.type) {
      case 'num': return { type: 'num', value: t.value };
      case 'str': return t.interp ? interpolate(t.value, t.line) : { type: 'str', value: t.value.replace(/\\([\\'])/g, '$1') };
      case 'var': return variable(t);
      case 'cast': {
        if (isOp('{')) {
          next();
          const e = expr(0);
          expect('}');
          if (t.value === '@' && isOp('{') && !peek().space) {
            next();
            const keys = expr(0);
            expect('}');
            return { type: 'hslice', e, keys, line: t.line };
          }
          return { type: 'deref', sigil: t.value, e, line: t.line };
        }
        const v = next();
        if (v.type !== 'var' || v.sigil !== '$') unsupported(`${t.value} of ${v.type}`, v);
        return { type: 'deref', sigil: t.value, e: { type: 'var', sigil: '$', name: v.value, line: v.line }, line: t.line };
      }
      case 'qw': return { type: 'list', items: t.value.map(value => ({ type: 'str', value })) };
      case 'regex': return { type: 'match', re: t.value, flags: t.flags, line: t.line };
      case 'subst': return { type: 'subst', re: t.value, repl: interpolate(t.repl, t.line), flags: t.flags, line: t.line };
      case 'readline':
        if (t.value !== '') unsupported(`<${t.value}>`, t);
        return { type: 'readline', line: t.line };
      case 'op':
        if (t.value === '(') {
          let e;
          if (isOp(')')) { next(); e = { type: 'list', items: [] }; }
          else {
            const inner = expr(0);
            expect(')');
            e = inner.type === 'list' ? inner : { type: 'paren', e: inner };
          }
          if (!isOp('[')) return e;
          next();
          const index = expr(0);
          expect(']');
          return { type: 'lslice', list: e, index, line: t.line };
        }
        if (t.value === '-' || t.value === '!' || t.value === '+')
          return { type: 'unop', op: t.value, e: expr(UNARY_BP), line: t.line };
        if (t.value === '++' || t.value === '--')
          return { type: 'prefix', op: t.value, e: expr(UNARY_BP), line: t.line };
        if (t.value === '\\') return { type: 'ref', e: expr(UNARY_BP), line: t.line };
        if (t.value === '[') {
          const items = endOfList() ? [] : asList(expr(0)).items;
          expect(']');
          return { type: 'anon', items, line: t.line };
        }
        break;
      case 'ident': return call(t);
    }
    throw new PerlError(`syntax error near "${t.value ?? t.type}"`, t.line);
  }

  function call(t) {
    const name = t.value;
    if (constants.has(name)) return constants.get(name);
    if (name === 'last'|| name === 'next') {
      const label = peek().type === 'ident' && /^[A-Z_][A-Z0-9_]*$/.test(peek().value) ? next().value : null;
      return { type: 'loopctl', op: name, label, line: t.line };
    }
    if (name === 'sub' && isOp('{')) return { type: 'anonsub', params: [], body: block(), line: t.line };
    if (name === 'return') return { type: 'return', e: endOfList() ? null : expr(LIST_OP_BP), line: t.line };
    if (name === 'my') {
      const paren = isOp('(') && next();
      const vars = [];
      do {
        const v = next();
        if (v.type !== 'var') unsupported('my declaration', v);
        vars.push({ type: 'var', sigil: v.sigil, name: v.value, line: v.line });
      } while (paren && isOp(',') && next());
      if (paren) expect(')');
      return { type: 'my', target: paren ? { type: 'list', items: vars } : vars[0], line: t.line };
    }
    if (NAMED_UNARY.has(name)) {
      if (isOp('(')) { next(); const a = isOp(')') ? [] : [expr(0)]; expect(')'); return { type: 'call', name, args: a, line: t.line }; }
      const ends = endOfList() || (peek().type === 'op' && BINARY[peek().value] && peek().value !== '-' && peek().value !== '+'); // abs -7
      return { type: 'call', name, args: ends ? [] : [expr(NAMED_UNARY_BP)], line: t.line };
    }
    if (LIST_OPS.has(name)) {
      const parens = isOp('(') && next();
      let cmp = null;
      if ((name === 'sort' || name === 'map' || name === 'grep') && isOp('{')) cmp = block();
      let args = [];
      if (parens) { if (!isOp(')')) args = asList(expr(0)).items; expect(')'); }
      else if (!endOfList()) args = asList(expr(LIST_OP_BP)).items;
      return { type: 'call', name, args, cmp, line: t.line };
    }
    if (isOp('(')) {
      next();
      const args = isOp(')') ? [] : asList(expr(0)).items;
      expect(')');
      return { type: 'usercall', name, args, line: t.line };
    }
    unsupported(`function or bareword "${name}"`, t);
  }

  function subExpr(code, line) {
    const saved = [toks, p];
    toks = lex(code).map(t => ({ ...t, line }));
    p = 0;
    try { return prefix(); } finally { [toks, p] = saved; }
  }

  // "1: $x\n" -> concatenation of literal and variable parts.
  function interpolate(s, line) {
    const parts = [];
    let lit = '';
    const ESC = { n: '\n', t: '\t', r: '\r', 0: '\0', a: '\x07', e: '\x1b' };
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { const d = s[++i]; lit += ESC[d] ?? d; continue; }
      if (c === '$') {
        const m = /\{(\w+)\}|(\w+)/y;
        m.lastIndex = i + 1;
        const r = m.exec(s);
        if (r) {
          let after = i + 1 + r[0].length;
          if (s.startsWith('->', after)) throw new PerlError('unsupported interpolation of ->', line);
          if (s[after] === '[' || s[after] === '{') {
            while (s[after] === '[' || s[after] === '{') {
              let depth = 0;
              do {
                if (after >= s.length) throw new PerlError('unterminated subscript in string', line);
                if (s[after] === '[' || s[after] === '{') depth++;
                else if (s[after] === ']' || s[after] === '}') depth--;
                after++;
              } while (depth);
            }
            if (lit) parts.push({ type: 'str', value: lit });
            lit = '';
            parts.push(subExpr(s.slice(i, after), line));
            i = after - 1;
            continue;
          }
          if (lit) parts.push({ type: 'str', value: lit });
          lit = '';
          parts.push({ type: 'var', sigil: '$', name: r[1] ?? r[2], line });
          i += r[0].length;
          continue;
        }
      }
      if (c === '@' && /[\w{]/.test(s[i + 1] ?? '')) throw new PerlError('unsupported array interpolation', line);
      lit += c;
    }
    if (lit || !parts.length) parts.push({ type: 'str', value: lit });
    // Even "$x" alone stays an interpolation: it makes a defined string out of undef.
    return parts.length === 1 && parts[0].type === 'str' ? parts[0] : { type: 'interp', parts };
  }

  return program();
}

// ============================================================================
// Values. Scalars are JS undefined | number | string.
// ============================================================================

// \@name: names the array rather than holding it, since variables are globals and a
// reassigned array must still be the one the reference sees.
class ArrayRef { constructor(name) { this.name = name; } }

function num(v) {
  if (typeof v === 'number') return v;
  if (v === undefined || v === '') return 0;
  const m = /^\s*([+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|inf(?:inity)?|nan))/i.exec(v);
  if (!m) return 0;
  const s = m[1].toLowerCase();
  if (s.includes('inf')) return s.startsWith('-') ? -Infinity : Infinity;
  if (s.includes('nan')) return NaN;
  return Number(m[1]);
}

function str(v) {
  if (typeof v === 'string') return v;
  if (v === undefined) return '';
  if (Number.isInteger(v) && Math.abs(v) < 1e21) return String(v);
  if (v === Infinity) return 'Inf';
  if (v === -Infinity) return '-Inf';
  if (Number.isNaN(v)) return 'NaN';
  let s = v.toPrecision(15); // Perl prints floats with %.15g
  if (s.includes('e')) {
    let [m, e] = s.split('e');
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    const n = Number(e);
    return `${m}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
  }
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

const truthy = v => !(v === undefined || v === '' || v === '0' || v === 0);

// Perl's % works on integers and takes the sign of the right operand.
function mod(a, b, line) {
  a = Math.trunc(num(a)); b = Math.trunc(num(b));
  if (b === 0) throw new PerlError('Illegal modulus zero', line);
  const r = a % b;
  return r !== 0 && (r < 0) !== (b < 0) ? r + b : r;
}

const regexCache = new Map();
function toRegExp(src, flags, line) {
  const key = src + '/' + flags;
  let re = regexCache.get(key);
  if (re) return re;
  for (const f of flags) if (!'ims'.includes(f)) throw new PerlError(`unsupported regex flag "${f}"`, line);
  if (/\$\w|@\w/.test(src.replace(/\\./g, ''))) throw new PerlError('unsupported interpolation in regex', line);
  src = src.replace(/\\([\s\S])/g, (m, c) => c === 'z' ? '(?![\\s\\S])' : m); // \z is end of string; JS reads it as "z"
  // Perl lets a group name repeat (%+ takes the first that matched); JS doesn't, so number the repeats.
  const seen = new Map();
  src = src.replace(/\(\?<([A-Za-z_]\w*)>/g, (m, name) => {
    const k = seen.get(name) ?? 0;
    seen.set(name, k + 1);
    return k ? `(?<${name}__${k}>` : m;
  });
  re = new RegExp(src, flags);
  regexCache.set(key, re);
  return re;
}

// ============================================================================
// Interpreter: walks the AST.
// ============================================================================

class Interp {
  constructor({ input = '', write = () => {}, taps = {} } = {}) {
    this.scalars = new Map();
    this.arrays = new Map();
    this.hashes = new Map();
    this.subs = new Map();
    this.captures = [];
    this.write = write;
    this.taps = taps;
    this.lines = input.match(/[^\n]*\n|[^\n]+$/g) ?? [];
    this.lineNo = 0;
  }

  run(ast) {
    for (const s of ast.body) if (s.type === 'sub') this.subs.set(s.name, s); // subs exist before their definition runs
    this.block(ast);
  }

  block(b) { for (const s of b.body) this.statement(s); }

  // Runs one pass of a loop body; false when it said `last`.
  // A `next LABEL` / `last LABEL` is only ours when the loop carries that label; otherwise it passes through.
  iteration(body, label) {
    try { this.block(body); return true; }
    catch (e) {
      if (e?.label !== undefined) { if (e.label !== label) throw e; e = e.signal; }
      if (e === LAST) return false;
      if (e === NEXT) return true;
      throw e;
    }
  }

  // Value of the last statement: a list for map blocks, a scalar for sort comparators.
  blockValue(b, inList) {
    let v = inList ? [] : undefined;
    for (const s of b.body) {
      if (s.type === 'expr') v = inList ? this.list(s.expr) : this.scalar(s.expr);
      else { this.statement(s); v = inList ? [] : undefined; }
    }
    return v;
  }

  statement(s) {
    this.line = s.line;
    switch (s.type) {
      case 'expr': this.scalar(s.expr); return;
      case 'sub': return; // defined up front by run()
      case 'if': if (truthy(this.scalar(s.cond)) !== s.negate) this.block(s.body); return;
      case 'while': while (truthy(this.scalar(s.cond)) && this.iteration(s.body, s.label)); return;
      case 'dowhile': do this.block(s.body); while (truthy(this.scalar(s.cond)) !== s.negate); return;
      case 'cfor':
        if (s.init) this.scalar(s.init);
        for (; !s.cond || truthy(this.scalar(s.cond)); s.step && this.scalar(s.step))
          if (!this.iteration(s.body, s.label)) break;
        return;
      case 'foreach': {
        const items = this.list(s.list);
        const saved = this.scalars.get(s.var);
        try {
          for (const v of items) { this.setScalar(s.var, v); if (!this.iteration(s.body, s.label)) break; }
        } finally { this.scalars.set(s.var, saved); } // also when a labelled next/last leaves us
        return;
      }
    }
    throw new PerlError(`unsupported statement ${s.type}`, s.line);
  }

  // ---- variables -----------------------------------------------------------

  getScalar(name) { return /^\d+$/.test(name) ? this.captures[+name] : this.scalars.get(name); }

  setScalar(name, v) {
    if (/^\d+$/.test(name)) throw new PerlError(`Modification of a read-only value attempted ($${name})`, this.line);
    this.scalars.set(name, v);
    this.taps.write?.('$' + name, v, this.line);
    return v;
  }

  array(name) {
    let a = this.arrays.get(name);
    if (!a) this.arrays.set(name, a = []);
    return a;
  }

  setArray(name, items) {
    items = items.slice(); // @a = @b = (...) must leave two separate arrays
    this.arrays.set(name, items);
    this.taps.write?.('@' + name, items.slice(), this.line);
  }

  hash(name) {
    let h = this.hashes.get(name);
    if (!h) this.hashes.set(name, h = new Map());
    return h;
  }

  setHash(name, pairs) {
    const h = this.hash(name);
    h.clear();
    for (let i = 0; i < pairs.length; i += 2) h.set(str(pairs[i]), pairs[i + 1]);
  }

  // Something assignable: { get(), set(v) }.
  lvalue(n) {
    switch (n.type) {
      case 'paren': return this.lvalue(n.e);
      case 'my': this.declare(n); return this.lvalue(n.target);
      case 'assign': { // ($x = EXPR) =~ s/// edits $x; a my target is already declared by the assign
        this.scalar(n);
        return this.lvalue(n.target.type === 'my' ? n.target.target : n.target);
      }
      case 'var':
        if (n.sigil === '$') return { get: () => this.getScalar(n.name), set: v => this.setScalar(n.name, v) };
        break;
      case 'elem': {
        const a = this.array(n.name);
        let i = Math.trunc(num(this.scalar(n.index)));
        if (i < 0) i += a.length;
        if (i < 0) return { get: () => undefined, set: () => { throw new PerlError('Modification of non-creatable array value attempted', n.line); } };
        return { get: () => a[i], set: v => (a[i] = v) };
      }
      case 'helem': {
        const h = this.hash(n.name), k = str(this.scalar(n.key));
        return { get: () => h.get(k), set: v => (h.set(k, v), v) };
      }
      case 'hrelem': { // a hash reference is the Map itself; an undefined base springs into one
        const b = this.lvalue(n.base);
        let h = b.get();
        if (h === undefined) b.set(h = new Map());
        if (!(h instanceof Map)) throw new PerlError('Not a HASH reference', n.line);
        const k = str(this.scalar(n.key));
        return { get: () => h.get(k), set: v => (h.set(k, v), v) };
      }
      case 'relem': {
        const a = this.arrayOf(this.scalar(n.base), n.line);
        let i = Math.trunc(num(this.scalar(n.index)));
        if (i < 0) i += a.length;
        if (i < 0) return { get: () => undefined, set: () => { throw new PerlError('Modification of non-creatable array value attempted', n.line); } };
        return { get: () => a[i], set: v => (a[i] = v) };
      }
    }
    throw new PerlError(`unsupported assignment to ${n.type}${n.sigil ? ' ' + n.sigil : ''}`, n.line);
  }

  // ---- evaluation ------------------------------------------------------------

  list(n) {
    switch (n.type) {
      case 'list': return n.items.flatMap(i => this.list(i));
      case 'paren': return this.list(n.e);
      case 'my': this.declare(n); return this.list(n.target);
      case 'var':
        if (n.sigil === '@') return this.array(n.name).slice();
        break;
      case 'deref':
        if (n.sigil === '@') return this.derefArray(n).slice();
        break;
      case 'readline': { // <> in list context reads the rest of the input
        const rest = this.lines.slice(this.lineNo);
        this.lineNo = this.lines.length;
        return rest;
      }
      case 'match': {
        const m = this.match(n);
        if (!m) return [];
        return m.length > 1 ? m.slice(1) : [1];
      }
      case 'binop':
        if (n.op === '..') {
          const a = Math.trunc(num(this.scalar(n.l))), b = Math.trunc(num(this.scalar(n.r)));
          const out = [];
          for (let i = a; i <= b; i++) out.push(i);
          return out;
        }
        break;
      case 'assign':
        // In list context a list assignment yields what it assigned to, not the right side.
        if (n.op === '=' && this.isListTarget(n.target)) return this.listAssign(n).assigned;
        break;
      case 'cond': return truthy(this.scalar(n.cond)) ? this.list(n.then) : this.list(n.else);
      case 'usercall':
      case 'callref': return this.callSub(n, 'list');
      case 'call':
        if (['sort', 'map', 'grep', 'split', 'keys'].includes(n.name)) return this.call(n, 'list');
        break;
      case 'lslice': {
        const items = this.list(n.list);
        if (!items.length) return [];
        return this.list(n.index).map(i => {
          i = Math.trunc(num(i));
          if (i < 0) i += items.length;
          return items[i];
        });
      }
    }
    return [this.scalar(n)];
  }

  scalar(n) {
    switch (n.type) {
      case 'num': return n.value;
      case 'str': return n.value;
      case 'interp': return n.parts.map(p => str(this.scalar(p))).join('');
      case 'var':
        if (n.sigil === '$') return this.getScalar(n.name);
        if (n.sigil === '@') return this.array(n.name).length;
        if (n.sigil === '%') return this.hash(n.name).size;
        if (n.sigil === '$#') return this.array(n.name).length - 1;
        break;
      case 'elem':
      case 'helem':
      case 'hrelem':
      case 'relem': return this.lvalue(n).get();
      case 'paren': return this.scalar(n.e);
      case 'my': this.declare(n); return this.scalar(n.target);
      case 'ref':
        if (n.e.type === 'var' && n.e.sigil === '@') return new ArrayRef(n.e.name);
        break;
      case 'anon': return this.list({ type: 'list', items: n.items });
      case 'deref':
        if (n.sigil === '@') return this.derefArray(n).length;
        if (n.sigil === '$#') return this.derefArray(n).length - 1;
        break;
      case 'list': { let v; for (const i of n.items) v = this.scalar(i); return v; } // comma operator
      case 'match': return this.match(n) ? 1 : '';
      case 'subst': return this.subst(n);
      case 'readline': return this.lines[this.lineNo++];
      case 'return': throw new Return(n.e ? (this.subCtx === 'list' ? this.list(n.e) : this.scalar(n.e)) : this.subCtx === 'list' ? [] : undefined);
      case 'loopctl': throw n.label ? { signal: n.op === 'next' ? NEXT : LAST, label: n.label } : n.op === 'next' ? NEXT : LAST;
      case 'assign':
        if (n.op === '=' && this.isListTarget(n.target)) return this.listAssign(n).count;
        return this.assign(n);
      case 'cond': return truthy(this.scalar(n.cond)) ? this.scalar(n.then) : this.scalar(n.else);
      case 'unop': {
        const v = this.scalar(n.e);
        switch (n.op) {
          case '-': return typeof v === 'string' && /^[A-Za-z_]/.test(v) ? '-' + v : -num(v);
          case '+': return v;
          case '!': return truthy(v) ? '' : 1;
        }
        break;
      }
      case 'postfix':
      case 'prefix': {
        const lv = this.lvalue(n.e);
        const old = lv.get();
        if (typeof old === 'string' && old !== '' && !/^\s*[-+]?[\d.]/.test(old) && n.op === '++')
          throw new PerlError('unsupported magic string increment', n.line);
        const nv = num(old) + (n.op === '++' ? 1 : -1);
        lv.set(nv);
        return n.type === 'prefix' ? nv : (old === undefined ? 0 : old);
      }
      case 'binop':
        if (n.op === '..') break; // flip-flop
        if (n.op === '//') { const l = this.scalar(n.l); return l ?? this.scalar(n.r); } // right side only when needed
        if (n.op === '||') { const l = this.scalar(n.l); return truthy(l) ? l : this.scalar(n.r); }
        if (n.op === '&&' || n.op === 'and') { const l = this.scalar(n.l); return truthy(l) ? this.scalar(n.r) : l; }
        if (n.op === '=~' && n.r.type === 'subst') return this.bindSubst(n);
        if (n.op === '=~' && n.r.type === 'match') { // match against EXPR instead of $_
          const saved = this.getScalar('_');
          this.setScalar('_', this.scalar(n.l));
          try { return this.match(n.r) ? 1 : ''; } finally { this.setScalar('_', saved); }
        }
        return this.binop(n.op, this.scalar(n.l), this.scalar(n.r), n);
      case 'call': return this.call(n, 'scalar');
      case 'anonsub': return n; // the AST node doubles as the code ref: all variables are global here
      case 'usercall':
      case 'callref': return this.callSub(n, 'scalar');
      case 'lslice': { const r = this.list(n); return r[r.length - 1]; }
    }
    throw new PerlError(`unsupported ${n.type}${n.op ? ` "${n.op}"` : ''}${n.sigil ? ` ${n.sigil}` : ''} in scalar context`, n.line ?? this.line);
  }

  binop(op, a, b, n) {
    switch (op) {
      case '+': return num(a) + num(b);
      case '-': return num(a) - num(b);
      case '*': return num(a) * num(b);
      case '/':
        if (num(b) === 0) throw new PerlError('Illegal division by zero', n.line);
        return num(a) / num(b);
      case '%': return mod(a, b, n.line);
      case '<': return num(a) < num(b) ? 1 : '';
      case '>': return num(a) > num(b) ? 1 : '';
      case '>=': return num(a) >= num(b) ? 1 : '';
      case '==': return num(a) === num(b) ? 1 : '';
      case '<=': return num(a) <= num(b) ? 1 : '';
      case '&':
        if (typeof a === 'string' && typeof b === 'string') throw new PerlError('unsupported string "&"', n.line);
        return Number(BigInt.asUintN(64, BigInt(Math.trunc(num(a)))) & BigInt.asUintN(64, BigInt(Math.trunc(num(b)))));
      case '<=>': { const x = num(a), y = num(b); return Number.isNaN(x) || Number.isNaN(y) ? undefined : x < y ? -1 : x > y ? 1 : 0; }
      case 'cmp': { const x = str(a), y = str(b); return x < y ? -1 : x > y ? 1 : 0; }
      case 'eq': return str(a) === str(b) ? 1 : '';
      case 'ne': return str(a) !== str(b) ? 1 : '';
    }
    throw new PerlError(`unsupported operator "${op}"`, n.line);
  }

  // Interpolates $vars and \Q..\E in a pattern. A $ before anything but a word character is an anchor.
  regexSource(src) {
    if (!/\$\w|\\Q/.test(src)) return src;
    const vars = s => s.replace(/\$(\w+)/g, (m, name) => str(this.getScalar(name)));
    return src.replace(/\\Q([\s\S]*?)(?:\\E|$)|\$(\w+)/g, (m, q, name) =>
      q !== undefined ? vars(q).replace(/[^\w]/g, '\\$&') : str(this.getScalar(name)));
  }

  // Matches against $_; sets $1.. on success only, as Perl does.
  match(n) {
    const m = toRegExp(this.regexSource(n.re), n.flags, n.line).exec(str(this.getScalar('_')));
    if (m) {
      this.captures = [...m];
      const named = new Map();
      for (const [k, v] of Object.entries(m.groups ?? {})) {
        const base = k.replace(/__\d+$/, '');
        if (v !== undefined && !named.has(base)) named.set(base, v);
      }
      this.hashes.set('+', named);
    }
    return m;
  }

  // split /PAT/, EXPR: captures are kept, trailing empty fields go, and an empty match splits between characters.
  splitOn(n) {
    const [pat, subject] = n.args;
    if (pat.type === 'str' && pat.value === ' ') { // awk mode
      const f = str(subject ? this.scalar(subject) : this.getScalar('_')).replace(/^\s+/, '').split(/\s+/);
      while (f.length && f[f.length - 1] === '') f.pop();
      return f;
    }
    if (pat.type !== 'match') throw new PerlError('unsupported split pattern', n.line);
    const rx = new RegExp(toRegExp(pat.re, pat.flags, n.line).source, pat.flags + 'g');
    const target = str(subject ? this.scalar(subject) : this.getScalar('_'));
    const out = [];
    let start = 0, m;
    while ((m = rx.exec(target))) {
      if (m[0] === '') {
        if (m.index >= target.length) break;
        if (m.index === start) { rx.lastIndex = m.index + 1; continue; }
      }
      out.push(target.slice(start, m.index), ...m.slice(1));
      start = rx.lastIndex = m.index + m[0].length;
    }
    out.push(target.slice(start));
    while (out.length && (out.at(-1) === '' || out.at(-1) === undefined)) out.pop();
    return out;
  }

  // s/// on $_: each match's replacement is evaluated with $1.. set; returns the count, or '' for none.
  // With /r, $_ is left alone and the result string is returned (the original when nothing matched).
  // EXPR =~ s///: $_ is borrowed for the substitution, and EXPR's variable gets the result.
  bindSubst(n) {
    const lv = this.lvalue(n.l);
    const saved = this.getScalar('_');
    this.setScalar('_', lv.get());
    try {
      const r = this.subst(n.r);
      if (!n.r.flags.includes('r') && r !== '') lv.set(this.getScalar('_'));
      return r;
    } finally {
      this.setScalar('_', saved);
    }
  }

  subst(n) {
    const re = toRegExp(this.regexSource(n.re), n.flags.replace(/[gr]/g, ''), n.line);
    const global = n.flags.includes('g');
    const rx = new RegExp(re.source, re.flags + (global ? 'g' : ''));
    const target = str(this.getScalar('_'));
    let out = '', last = 0, count = 0, m;
    while ((m = rx.exec(target))) {
      count++;
      this.captures = [...m];
      out += target.slice(last, m.index) + str(this.scalar(n.repl));
      last = m.index + m[0].length;
      if (m[0] === '') rx.lastIndex++;
      if (!global) break;
    }
    const result = out + target.slice(last);
    if (n.flags.includes('r')) return count ? result : target;
    if (!count) return '';
    this.setScalar('_', result);
    return count;
  }

  // my: each variable starts over as undef or empty, as in each pass through a loop body.
  // Variables are still globals here, so closures and references to them aren't modelled.
  declare(n) {
    const vars = n.target.type === 'list' ? n.target.items : [n.target];
    for (const v of vars) {
      if (v.sigil === '$') this.scalars.set(v.name, undefined);
      else if (v.sigil === '@') this.arrays.set(v.name, []);
      else this.hashes.set(v.name, new Map());
    }
  }

  derefArray(n) { return this.arrayOf(this.scalar(n.e), n.line); }

  // [ ... ] makes the array itself the reference; \@name names a global one.
  arrayOf(r, line) {
    if (Array.isArray(r)) return r;
    if (!(r instanceof ArrayRef)) throw new PerlError('Not an ARRAY reference', line);
    return this.array(r.name);
  }

  isListTarget(t) {
    if (t.type === 'my') return this.isListTarget(t.target);
    return t.type === 'list' || t.type === 'paren' || t.type === 'hslice' || (t.type === 'var' && (t.sigil === '@' || t.sigil === '%'));
  }

  // (LIST) = ... and @a = ...; returns the right side's values (in scalar
  // context Perl gives their count).
  // Returns the right side's count (its scalar-context value) and what each target got (its list-context
  // value); the targets are evaluated once, so subscripts like $a[$i++] don't run twice.
  listAssign(n) {
    const values = this.list(n.value);
    let target = n.target;
    if (target.type === 'my') { this.declare(target); target = target.target; }
    if (target.type === 'var' && target.sigil === '%') {
      this.setHash(target.name, values);
      return { count: values.length, assigned: values.slice() };
    }
    if (target.type === 'var') { this.setArray(target.name, values); return { count: values.length, assigned: values.slice() }; }
    if (target.type === 'hslice') {
      const b = this.lvalue(target.e);
      let h = b.get();
      if (h === undefined) b.set(h = new Map());
      if (!(h instanceof Map)) throw new PerlError('Not a HASH reference', target.line);
      const keys = this.list(target.keys).map(str);
      keys.forEach((k, i) => h.set(k, values[i]));
      return { count: values.length, assigned: keys.map(k => h.get(k)) };
    }
    const assigned = [];
    let i = 0;
    for (const t of target.type === 'paren' ? [target.e] : target.items) {
      if (t.type === 'var' && t.sigil === '@') { this.setArray(t.name, values.slice(i)); assigned.push(...values.slice(i)); i = values.length; }
      else if (t.type === 'var' && t.sigil === '%') { this.setHash(t.name, values.slice(i)); assigned.push(...values.slice(i)); i = values.length; }
      else { const lv = this.lvalue(t); lv.set(values[i++]); assigned.push(lv.get()); }
    }
    return { count: values.length, assigned };
  }

  assign(n) {
    const lv = this.lvalue(n.target);
    if (n.op === '=') return lv.set(this.scalar(n.value));
    return lv.set(this.binop(n.op.slice(0, -1), lv.get(), this.scalar(n.value), n));
  }

  // Signature parameters are globals here, saved and restored around the call so recursion works.
  callSub(n, ctx) {
    const sub = n.type === 'callref' ? this.scalar(n.f) : this.subs.get(n.name);
    if (!sub) throw new PerlError(`Undefined subroutine &main::${n.name} called`, n.line);
    const args = n.args.flatMap(a => this.list(a));
    const saved = sub.params.map(p => this.scalars.get(p));
    const savedArgs = this.arrays.get('_');
    this.arrays.set('_', args.slice());
    sub.params.forEach((p, i) => this.setScalar(p, args[i]));
    const savedCtx = this.subCtx;
    this.subCtx = ctx;
    try { return this.blockValue(sub.body, ctx === 'list'); }
    catch (e) { if (e instanceof Return) return e.value; throw e; }
    finally {
      this.subCtx = savedCtx;
      sub.params.forEach((p, i) => this.scalars.set(p, saved[i]));
      this.arrays.set('_', savedArgs);
    }
  }

  call(n, ctx) {
    const arg = () => n.args.length ? this.scalar(n.args[0]) : this.getScalar('_');
    switch (n.name) {
      case 'defined': return arg() !== undefined ? 1 : '';
      case 'int': return Math.trunc(num(arg()));
      case 'delete': {
        const t = n.args[0];
        if (t?.type !== 'helem') throw new PerlError('unsupported delete target', n.line);
        const h = this.hash(t.name), k = str(this.scalar(t.key));
        const v = h.get(k);
        h.delete(k);
        return v;
      }
      case 'exists': {
        const t = n.args[0];
        if (t?.type !== 'helem') throw new PerlError('unsupported exists target', n.line);
        return this.hash(t.name).has(str(this.scalar(t.key))) ? 1 : '';
      }
      case 'scalar': return arg();
      case 'caller': return undefined; // only the main program runs, so never called from anywhere
      case 'abs': return Math.abs(num(arg()));
      case 'min': { // List::Util::min returns the smallest element itself, not its number
        const items = n.args.flatMap(a => this.list(a));
        return items.reduce((m, v) => (num(v) < num(m) ? v : m), items[0]);
      }
      case 'say':
      case 'print': {
        const items = n.args.length ? n.args.flatMap(a => this.list(a)) : [this.getScalar('_')];
        this.write(items.map(str).join('') + (n.name === 'say' ? '\n' : ''));
        return 1;
      }
      case 'push': {
        const [target, ...rest] = n.args;
        if (target?.sigil !== '@') throw new PerlError('unsupported push target', n.line);
        let a;
        if (target.type === 'var') a = this.array(target.name);
        else { // push @{EXPR}: an undefined EXPR springs into an array
          const lv = this.lvalue(target.e);
          if (lv.get() === undefined) lv.set([]);
          a = this.arrayOf(lv.get(), n.line);
        }
        a.push(...rest.flatMap(r => this.list(r)));
        return a.length;
      }
      case 'join': {
        const [sep, ...rest] = n.args.flatMap(a => this.list(a));
        return rest.map(str).join(str(sep));
      }
      case 'sum0': return n.args.flatMap(a => this.list(a)).reduce((s, v) => s + num(v), 0);
      case 'sprintf': {
        const [fmt, ...rest] = n.args.flatMap(a => this.list(a));
        let i = 0;
        return str(fmt).replace(/%([%dsox])/g, (m, c) => {
          if (c === '%') return '%';
          const v = rest[i++];
          if (c === 's') return str(v);
          const k = Math.trunc(num(v));
          return c === 'd' ? String(k) : k.toString(c === 'o' ? 8 : 16);
        });
      }
      case 'shift': return this.array(n.args[0]?.name ?? '_').shift();
      case 'keys': {
        const t = n.args[0];
        if (t?.type !== 'var' || t.sigil !== '%') throw new PerlError('unsupported keys target', n.line);
        const ks = [...this.hash(t.name).keys()];
        return ctx === 'list' ? ks : ks.length;
      }
      case 'split': {
        if (n.args.length) {
          const f = this.splitOn(n);
          return ctx === 'list' ? f : f.length;
        }
        // awk mode: split ' ', $_
        const f = str(this.getScalar('_')).replace(/^\s+/, '').split(/\s+/);
        while (f.length && f[f.length - 1] === '') f.pop();
        return ctx === 'list' ? f : f.length;
      }
      case 'chomp': {
        // chomp(@a = ...) assigns first, then chomps the array it assigned to.
        let t = n.args[0];
        if (t?.type === 'assign') { this.scalar(t); t = t.target; }
        if (!t || t.type !== 'var' || t.sigil !== '@') throw new PerlError('unsupported chomp target', n.line);
        let removed = 0;
        const out = this.array(t.name).map(s => {
          const x = str(s);
          if (!x.endsWith('\n')) return s;
          removed++;
          return x.slice(0, -1);
        });
        this.setArray(t.name, out);
        return removed;
      }
      case 'sort': {
        if (ctx !== 'list') throw new PerlError('unsupported sort in scalar context', n.line);
        const items = n.args.flatMap(a => this.list(a));
        if (!n.cmp) return items.sort((x, y) => { x = str(x); y = str(y); return x < y ? -1 : x > y ? 1 : 0; });
        const sa = this.scalars.get('a'), sb = this.scalars.get('b');
        items.sort((x, y) => { this.scalars.set('a', x); this.scalars.set('b', y); return num(this.blockValue(n.cmp)); });
        this.scalars.set('a', sa); this.scalars.set('b', sb);
        return items;
      }
      case 'map': {
        const [fn, ...rest] = n.cmp ? [null, ...n.args] : n.args; // map EXPR, LIST
        const items = rest.flatMap(a => this.list(a));
        const saved = this.scalars.get('_');
        const out = [];
        for (const v of items) { this.setScalar('_', v); out.push(...(fn ? this.list(fn) : this.blockValue(n.cmp, true))); }
        this.scalars.set('_', saved);
        return ctx === 'list' ? out : out.length;
      }
      case 'grep': {
        const [test, ...rest] = n.cmp ? [null, ...n.args] : n.args; // grep EXPR, LIST
        const items = rest.flatMap(a => this.list(a));
        const saved = this.scalars.get('_');
        const out = [];
        for (const v of items) {
          this.setScalar('_', v);
          if (truthy(test ? this.scalar(test) : this.blockValue(n.cmp))) out.push(v);
        }
        this.scalars.set('_', saved);
        return ctx === 'list' ? out : out.length;
      }
    }
    throw new PerlError(`unsupported function "${n.name}"`, n.line);
  }
}

// ============================================================================

function run(source, { input = '', write, taps } = {}) {
  let out = '';
  new Interp({ input, taps, write: s => { out += s; write?.(s); } }).run(parse(source));
  return out;
}

// source: the site builds its worker from this, as a file:// page can't load one by URL
const Perl = { run, parse, PerlError, source: `(${perlRuntime})(globalThis);` };
if (typeof module === 'object' && module.exports) module.exports = Perl;
else root.Perl = Perl;

})(typeof globalThis !== 'undefined' ? globalThis : this);
