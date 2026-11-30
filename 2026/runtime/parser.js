// Perl parser: tokens -> AST. Precedence climbing over Perl's operator table
// (perlop). The grammar can know about more than the interpreter implements;
// the interpreter reports anything it can't run yet.

import { lex, PerlError } from './lexer.js';

// Binary operators: [left binding power, right binding power]. Higher binds
// tighter; right-associative operators have rbp < lbp.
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
  // named unary operators sit at 140
  '<<': [150, 151], '>>': [150, 151],
  '+': [160, 161], '-': [160, 161], '.': [160, 161],
  '*': [170, 171], '/': [170, 171], '%': [170, 171], 'x': [170, 171],
  '=~': [180, 181], '!~': [180, 181],
  // unary ! ~ \ - + at 190
  '**': [201, 200],
};
const NAMED_UNARY_BP = 141;
const UNARY_BP = 190;
const LIST_OP_BP = 31; // a list operator's arguments: everything up to "and"/"or"

const WORD_OPS = new Set(['or', 'xor', 'and', 'not', 'eq', 'ne', 'cmp', 'lt', 'gt', 'le', 'ge', 'x']);
export const NAMED_UNARY = new Set(['int', 'abs', 'defined']);
export const LIST_OPS = new Set(['say', 'print']);

export function parse(src) {
  const toks = lex(src);
  let p = 0;
  const peek = (o = 0) => toks[p + o];
  const next = () => toks[p++];
  const isOp = (v, t = peek()) => (t.type === 'op' || (t.type === 'ident' && WORD_OPS.has(t.value))) && t.value === v;
  const expect = v => {
    const t = next();
    if (!isOp(v, t)) throw new PerlError(`expected "${v}" but found "${t.value ?? t.type}"`, t.line);
    return t;
  };
  const unsupported = (what, t = peek()) => { throw new PerlError(`unsupported ${what}`, t.line); };

  function program() {
    const body = [];
    while (peek().type !== 'eof') { const s = statement(); if (s) body.push(s); }
    return { type: 'block', body };
  }

  function block() {
    expect('{');
    const body = [];
    while (!isOp('}')) {
      if (peek().type === 'eof') throw new PerlError('missing "}"', peek().line);
      const s = statement();
      if (s) body.push(s);
    }
    next();
    return { type: 'block', body };
  }

  function statement() {
    const t = peek();
    if (isOp(';')) { next(); return null; }
    if (t.type === 'ident') {
      if (t.value === 'use' || t.value === 'no') {
        while (!isOp(';')) next();
        next();
        return null;
      }
      if (t.value === 'while') {
        next(); expect('(');
        let cond = expr();
        expect(')');
        // while (<>) means while (defined($_ = <>))
        if (cond.type === 'readline')
          cond = { type: 'call', name: 'defined', args: [{ type: 'assign', op: '=', target: { type: 'var', sigil: '$', name: '_' }, value: cond }], line: t.line };
        return { type: 'while', cond, body: block(), line: t.line };
      }
    }

    const e = expr();
    let s = { type: 'expr', expr: e, line: t.line };
    const m = peek();
    if (m.type === 'ident' && (m.value === 'if' || m.value === 'unless')) {
      next();
      s = { type: 'if', cond: expr(), negate: m.value === 'unless', body: { type: 'block', body: [s] }, line: m.line };
    } else if (m.type === 'ident' && ['while', 'until', 'for', 'foreach'].includes(m.value)) {
      unsupported(`statement modifier "${m.value}"`, m);
    }
    if (!isOp('}')) expect(';');
    return s;
  }

  function expr(minBp = 0) {
    let left = prefix();
    for (;;) {
      const t = peek();
      const op = (t.type === 'op' || (t.type === 'ident' && WORD_OPS.has(t.value))) ? t.value : null;
      if (op === '++' || op === '--') {
        if (220 < minBp) break;
        next();
        left = { type: 'postfix', op, e: left, line: t.line };
        continue;
      }
      const bp = BINARY[op];
      if (!bp || bp[0] < minBp) break;
      next();
      if (op === ',' || op === '=>') {
        // trailing comma, or end of list
        if (isOp(')') || isOp(';') || isOp(']') || isOp('}') || peek().type === 'eof') {
          left = asList(left);
          continue;
        }
        const right = expr(bp[1]);
        left = { type: 'list', items: [...asList(left).items, right] };
        continue;
      }
      if (op === '?') {
        const then = expr(0);
        expect(':');
        left = { type: 'cond', cond: left, then, else: expr(bp[1]), line: t.line };
        continue;
      }
      const right = expr(bp[1]);
      if (op.endsWith('=') && bp[1] < bp[0] && op !== '==' && op !== '<=' && op !== '>=' && op !== '!=')
        left = { type: 'assign', op, target: left, value: right, line: t.line };
      else
        left = { type: 'binop', op, l: left, r: right, line: t.line };
    }
    return left;
  }

  function asList(n) { return n.type === 'list' ? n : { type: 'list', items: [n] }; }

  function prefix() {
    const t = next();
    switch (t.type) {
      case 'num': return { type: 'num', value: t.value };
      case 'str': return t.interp ? interpolate(t.value, t.line) : { type: 'str', value: singleQuoted(t.value) };
      case 'var': return { type: 'var', sigil: t.sigil, name: t.value, line: t.line };
      case 'regex': return { type: 'match', re: t.value, flags: t.flags, line: t.line };
      case 'readline':
        if (t.value !== '') unsupported(`<${t.value}>`, t);
        return { type: 'readline', line: t.line };
      case 'op':
        if (t.value === '(') {
          if (isOp(')')) { next(); return { type: 'list', items: [] }; }
          const e = expr(0);
          expect(')');
          return e.type === 'list' ? e : { type: 'paren', e };
        }
        if (t.value === '-' || t.value === '!' || t.value === '+')
          return { type: 'unop', op: t.value, e: expr(UNARY_BP), line: t.line };
        if (t.value === '++' || t.value === '--')
          return { type: 'prefix', op: t.value, e: expr(UNARY_BP), line: t.line };
        break;
      case 'ident': return call(t);
    }
    throw new PerlError(`syntax error near "${t.value ?? t.type}"`, t.line);
  }

  function call(t) {
    const name = t.value;
    if (NAMED_UNARY.has(name)) {
      if (isOp('(')) { next(); const a = isOp(')') ? [] : [expr(0)]; expect(')'); return { type: 'call', name, args: a, line: t.line }; }
      const ends = isOp(';') || isOp(')') || isOp('}') || (peek().type === 'op' && BINARY[peek().value]);
      return { type: 'call', name, args: ends ? [] : [expr(NAMED_UNARY_BP)], line: t.line };
    }
    if (LIST_OPS.has(name)) {
      let args;
      if (isOp('(')) { next(); args = isOp(')') ? { items: [] } : asList(expr(0)); expect(')'); }
      else args = (isOp(';') || isOp('}')) ? { items: [] } : asList(expr(LIST_OP_BP));
      return { type: 'call', name, args: args.items, line: t.line };
    }
    unsupported(`function or bareword "${name}"`, t);
  }

  function singleQuoted(s) { return s.replace(/\\([\\'])/g, '$1'); }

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
          if (s[i + 1 + r[0].length] === '[' || s[i + 1 + r[0].length] === '{' || s.startsWith('->', i + 1 + r[0].length))
            throw new PerlError('unsupported interpolation of subscripts', line);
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
    return parts.length === 1 ? parts[0] : { type: 'interp', parts };
  }

  return program();
}
