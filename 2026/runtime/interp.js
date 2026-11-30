// Tree-walking evaluator. Scalars are JS undefined | number | string.
// Anything not implemented yet throws PerlError("unsupported ...") so the
// Runtime agent knows exactly what the next solution needs.

import { PerlError } from './lexer.js';

// ---- Perl value semantics ---------------------------------------------------

export function num(v) {
  if (typeof v === 'number') return v;
  if (v === undefined || v === '') return 0;
  const m = /^\s*([+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|inf(?:inity)?|nan))/i.exec(v);
  if (!m) return 0;
  const s = m[1].toLowerCase();
  if (s.includes('inf')) return s.startsWith('-') ? -Infinity : Infinity;
  if (s.includes('nan')) return NaN;
  return Number(m[1]);
}

export function str(v) {
  if (typeof v === 'string') return v;
  if (v === undefined) return '';
  if (Number.isInteger(v) && Math.abs(v) < 1e21) return String(v);
  if (v === Infinity) return 'Inf';
  if (v === -Infinity) return '-Inf';
  if (Number.isNaN(v)) return 'NaN';
  // Perl prints floats with %.15g
  let s = v.toPrecision(15);
  if (s.includes('e')) {
    let [m, e] = s.split('e');
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    const n = Number(e);
    return `${m}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
  }
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

export function truthy(v) {
  return !(v === undefined || v === '' || v === '0' || v === 0);
}

// Perl's % works on integers and takes the sign of the right operand.
function mod(a, b) {
  a = Math.trunc(num(a)); b = Math.trunc(num(b));
  if (b === 0) throw new PerlError('Illegal modulus zero');
  const r = a % b;
  return r !== 0 && (r < 0) !== (b < 0) ? r + b : r;
}

// Perl regex -> JS RegExp. Identical for the simple cases; grow as needed.
const regexCache = new Map();
function toRegExp(src, flags, line) {
  const key = src + '/' + flags;
  let re = regexCache.get(key);
  if (re) return re;
  for (const f of flags) if (!'imsx'.includes(f)) throw new PerlError(`unsupported regex flag "${f}"`, line);
  if (flags.includes('x')) throw new PerlError('unsupported regex flag "x"', line);
  if (/\$\w|@\w/.test(src.replace(/\\./g, ''))) throw new PerlError('unsupported interpolation in regex', line);
  re = new RegExp(src, flags.replace('x', ''));
  regexCache.set(key, re);
  return re;
}

// ---- interpreter ------------------------------------------------------------

export class Interp {
  constructor({ input = '', write = () => {}, taps = {} } = {}) {
    this.scalars = new Map();
    this.captures = [];
    this.write = write;
    this.taps = taps;
    this.lines = input.match(/[^\n]*\n|[^\n]+$/g) ?? [];
    this.lineNo = 0;
  }

  run(ast) { this.block(ast); }

  block(b) { for (const s of b.body) this.statement(s); }

  statement(s) {
    this.line = s.line;
    switch (s.type) {
      case 'expr': this.scalar(s.expr); return;
      case 'if': if (truthy(this.scalar(s.cond)) !== s.negate) this.block(s.body); return;
      case 'while': while (truthy(this.scalar(s.cond))) this.block(s.body); return;
    }
    throw new PerlError(`unsupported statement ${s.type}`, s.line);
  }

  getScalar(name) {
    if (/^\d+$/.test(name)) return this.captures[+name];
    return this.scalars.get(name);
  }

  setScalar(name, v) {
    if (/^\d+$/.test(name)) throw new PerlError(`Modification of a read-only value attempted ($${name})`, this.line);
    this.scalars.set(name, v);
    this.taps.write?.(name, v, this.line);
    return v;
  }

  lvalue(n) {
    if (n.type === 'var' && n.sigil === '$') return n.name;
    if (n.type === 'paren') return this.lvalue(n.e);
    throw new PerlError(`unsupported assignment target ${n.type}`, n.line);
  }

  // Evaluate in list context.
  list(n) {
    switch (n.type) {
      case 'list': return n.items.flatMap(i => this.list(i));
      case 'paren': return this.list(n.e);
      case 'match': {
        const m = this.match(n);
        if (!m) return [];
        return m.length > 1 ? m.slice(1) : [1];
      }
    }
    return [this.scalar(n)];
  }

  match(n) {
    const re = toRegExp(n.re, n.flags, n.line);
    const m = re.exec(str(this.getScalar('_')));
    if (m) this.captures = [...m];
    return m;
  }

  // Evaluate in scalar context.
  scalar(n) {
    switch (n.type) {
      case 'num': return n.value;
      case 'str': return n.value;
      case 'interp': return n.parts.map(p => str(this.scalar(p))).join('');
      case 'var':
        if (n.sigil !== '$') break;
        return this.getScalar(n.name);
      case 'paren': return this.scalar(n.e);
      case 'list': {
        // comma operator in scalar context: last value
        let v;
        for (const i of n.items) v = this.scalar(i);
        return v;
      }
      case 'match': return this.match(n) ? 1 : '';
      case 'readline': return this.lines[this.lineNo++];
      case 'assign': return this.assign(n);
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
        const name = this.lvalue(n.e);
        const old = this.getScalar(name);
        if (n.op === '--') { this.setScalar(name, num(old) - 1); return n.type === 'prefix' ? num(old) - 1 : num(old); }
        if (typeof old === 'string' && old !== '' && !/^\d/.test(old)) break; // magic string increment: later
        this.setScalar(name, num(old) + 1);
        return n.type === 'prefix' ? num(old) + 1 : (old === undefined ? 0 : old);
      }
      case 'binop': return this.binop(n.op, this.scalar(n.l), this.scalar(n.r), n);
      case 'call': return this.call(n);
    }
    throw new PerlError(`unsupported ${n.type}${n.op ? ` "${n.op}"` : ''}`, n.line ?? this.line);
  }

  binop(op, a, b, n) {
    switch (op) {
      case '+': return num(a) + num(b);
      case '-': return num(a) - num(b);
      case '*': return num(a) * num(b);
      case '/':
        if (num(b) === 0) throw new PerlError('Illegal division by zero', n.line);
        return num(a) / num(b);
      case '%': return mod(a, b);
      case '<': return num(a) < num(b) ? 1 : '';
      case 'cmp': { const x = str(a), y = str(b); return x < y ? -1 : x > y ? 1 : 0; }
    }
    throw new PerlError(`unsupported operator "${op}"`, n.line);
  }

  assign(n) {
    const name = this.lvalue(n.target);
    if (n.op === '=') return this.setScalar(name, this.scalar(n.value));
    const op = n.op.slice(0, -1);
    return this.setScalar(name, this.binop(op, this.getScalar(name), this.scalar(n.value), n));
  }

  call(n) {
    const arg = () => n.args.length ? this.scalar(n.args[0]) : this.getScalar('_');
    switch (n.name) {
      case 'defined': return arg() !== undefined ? 1 : '';
      case 'int': return Math.trunc(num(arg()));
      case 'abs': return Math.abs(num(arg()));
      case 'say':
      case 'print': {
        const items = n.args.length ? n.args.flatMap(a => this.list(a)) : [this.getScalar('_')];
        this.write(items.map(str).join('') + (n.name === 'say' ? '\n' : ''));
        return 1;
      }
    }
    throw new PerlError(`unsupported function "${n.name}"`, n.line);
  }
}
