// Same format as tools/lib/Checks.pm. Returns [{ name, input?, p1?, p2? }].
// The "input" block has no inline text: the caller supplies the real input.
export function parseChecks(text) {
  const blocks = [];
  let cur = null;
  for (const line of text.split('\n')) {
    let m;
    if ((m = /^==\s*(\S+)/.exec(line))) blocks.push(cur = { name: m[1], lines: [] });
    else if ((m = /^--\s*(p[12])\s+(\S+)/.exec(line))) { if (cur) cur[m[1]] = m[2]; }
    else if (cur) cur.lines.push(line);
  }
  for (const b of blocks) {
    while (b.lines.length && /^\s*$/.test(b.lines.at(-1))) b.lines.pop();
    if (b.name !== 'input') b.input = b.lines.map(l => l + '\n').join('');
    delete b.lines;
  }
  return blocks;
}
