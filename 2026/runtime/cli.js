#!/usr/bin/env node
// node runtime/cli.js script.pl [input]   (input defaults to stdin)
import { readFileSync } from 'node:fs';
import { run, PerlError } from './perl.js';

const [script, inputFile] = process.argv.slice(2);
if (!script) { console.error('usage: cli.js script.pl [input]'); process.exit(2); }

try {
  run(readFileSync(script, 'utf8'), {
    input: readFileSync(inputFile ?? 0, 'utf8'),
    write: s => process.stdout.write(s),
  });
} catch (e) {
  if (!(e instanceof PerlError)) throw e;
  console.error(`${script}: ${e.message}`);
  process.exit(255);
}
