// Entry point, shared by Node (cli.js, tests) and the browser (web/).
//   run(source, { input, write, taps }) -> collected stdout
//   taps.write(name, value, line) is called on every scalar assignment.

import { parse } from './parser.js';
import { Interp } from './interp.js';
export { PerlError } from './lexer.js';

export function run(source, { input = '', write, taps } = {}) {
  let out = '';
  const interp = new Interp({ input, taps, write: s => { out += s; write?.(s); } });
  interp.run(parse(source));
  return out;
}
