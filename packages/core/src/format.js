// Label formatting, with no imports, so the public-page script (content.js) can use it without the locales.

/**
 * Fills `{0}` with `arg`, like .NET's string.Format with one argument (`{{` and `}}` are literal braces).
 * A label with any other placeholder or a stray brace is returned unchanged (labels can be overridden by the host,
 * so a broken one must not throw).
 */
export function formatLabel(label, arg) {
  const text = String(label ?? '');
  const value = String(arg ?? '');
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      if (text[i + 1] === '{') {
        out += '{';
        i++;
      } else if (text.startsWith('{0}', i)) {
        out += value;
        i += 2;
      } else {
        return text;
      }
    } else if (c === '}') {
      if (text[i + 1] !== '}') return text;
      out += '}';
      i++;
    } else {
      out += c;
    }
  }
  return out;
}
