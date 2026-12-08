// Small Perl highlighter for display only. Returns HTML.
const escHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const RULES = [
  ['com', /#.*/y],
  ['str', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y],
  ['var', /\$(?:\w+|[^\s\w])|[@%](?=[\w{$])\w*/y],
  ['re', /(?<=[(=~!,;{]\s*|^\s*)\/(?:\\.|[^/\\\n])+\/[a-z]*/my],
  ['num', /\b\d[\d_]*(?:\.\d+)?\b/y],
  ['kw', /\b(?:use|no|my|our|sub|if|elsif|else|unless|while|until|for|foreach|return|last|next|and|or|not|cmp|eq|ne|lt|gt|le|ge|x)\b/y],
  ['fn', /\b(?:say|print|int|abs|defined|map|grep|sort|split|join|keys|values|push|pop|shift|length|substr|sprintf|reverse)\b/y],
];

function highlightPerl(src) {
  let out = '', i = 0, plain = '';
  outer: while (i < src.length) {
    for (const [cls, re] of RULES) {
      re.lastIndex = i;
      const m = re.exec(src);
      if (m && m.index === i && m[0]) {
        out += escHtml(plain); plain = '';
        // A string can span lines, and the page wraps each line in its own element.
        out += m[0].split('\n').map(s => `<span class="t-${cls}">${escHtml(s)}</span>`).join('\n');
        i += m[0].length;
        continue outer;
      }
    }
    plain += src[i++];
  }
  return out + escHtml(plain);
}
