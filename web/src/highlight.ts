const OXIDE_KEYWORDS = new Set([
  "pub",
  "import",
  "as",
  "type",
  "effect",
  "fn",
  "let",
  "assert",
  "case",
  "if",
  "needs",
  "fails",
  "provide",
  "try",
  "fail",
  "test",
  "where",
]);

const OXIDE_CONSTS = new Set(["True", "False", "Nil"]);

const JS_KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "function",
  "return",
  "export",
  "import",
  "from",
  "as",
  "if",
  "else",
  "while",
  "for",
  "break",
  "continue",
  "switch",
  "case",
  "default",
  "try",
  "catch",
  "throw",
  "new",
  "class",
  "extends",
  "typeof",
  "instanceof",
  "true",
  "false",
  "null",
  "undefined",
  "of",
  "in",
]);

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isIdentStart(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
}

function isIdentCont(ch: string): boolean {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

export function highlightOxide(src: string): string {
  const n = src.length;
  let i = 0;
  let out = "";

  while (i < n) {
    const ch = src[i];

    // Line comment
    if (ch === "/" && src[i + 1] === "/") {
      const start = i;
      while (i < n && src[i] !== "\n") i++;
      out += `<span class="tok-cmt">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }

    // Triple-quoted string
    if (ch === '"' && src[i + 1] === '"' && src[i + 2] === '"') {
      const start = i;
      i += 3;
      while (i < n && !(src[i] === '"' && src[i + 1] === '"' && src[i + 2] === '"')) {
        i++;
      }
      if (i < n) i += 3;
      out += `<span class="tok-str">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }

    // Double-quoted string with ${...} interpolation
    if (ch === '"') {
      let buf = '"';
      i++;
      out += '<span class="tok-str">';
      while (i < n && src[i] !== '"') {
        if (src[i] === "\\" && i + 1 < n) {
          buf += src[i] + src[i + 1];
          i += 2;
          continue;
        }
        if (src[i] === "$" && src[i + 1] === "{") {
          out += escHtml(buf) + "</span>";
          buf = "";
          out += '<span class="tok-interp">${</span>';
          i += 2;
          const exprStart = i;
          let depth = 1;
          while (i < n && depth > 0) {
            if (src[i] === "{") depth++;
            else if (src[i] === "}") depth--;
            if (depth > 0) i++;
          }
          out += highlightOxide(src.slice(exprStart, i));
          if (i < n && src[i] === "}") {
            out += '<span class="tok-interp">}</span>';
            i++;
          }
          out += '<span class="tok-str">';
          continue;
        }
        buf += src[i];
        i++;
      }
      if (i < n && src[i] === '"') {
        buf += '"';
        i++;
      }
      out += escHtml(buf) + "</span>";
      continue;
    }

    // Number literal
    if (isDigit(ch)) {
      const start = i;
      while (i < n && (isDigit(src[i]) || src[i] === "_")) i++;
      if (src[i] === "." && i + 1 < n && isDigit(src[i + 1])) {
        i++;
        while (i < n && (isDigit(src[i]) || src[i] === "_")) i++;
      }
      out += `<span class="tok-num">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }

    // Dot-prefixed variant literal (.Some, .None, .Formal)
    if (ch === "." && i + 1 < n && src[i + 1] >= "A" && src[i + 1] <= "Z") {
      const start = i;
      i += 2;
      while (i < n && isIdentCont(src[i])) i++;
      out += `<span class="tok-var">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }

    // Operators
    const two = src.slice(i, i + 2);
    if (
      two === "|>" ||
      two === "->" ||
      two === ".." ||
      two === "==" ||
      two === "!=" ||
      two === "<=" ||
      two === ">=" ||
      two === "&&" ||
      two === "||"
    ) {
      out += `<span class="tok-op">${escHtml(two)}</span>`;
      i += 2;
      continue;
    }

    // Identifier / keyword / type
    if (isIdentStart(ch)) {
      const start = i;
      while (i < n && isIdentCont(src[i])) i++;
      const word = src.slice(start, i);
      if (OXIDE_KEYWORDS.has(word)) {
        out += `<span class="tok-kw">${word}</span>`;
      } else if (OXIDE_CONSTS.has(word)) {
        out += `<span class="tok-bool">${word}</span>`;
      } else if (word[0] >= "A" && word[0] <= "Z") {
        out += `<span class="tok-ty">${word}</span>`;
      } else if (src[i] === "(") {
        out += `<span class="tok-fn">${word}</span>`;
      } else {
        out += escHtml(word);
      }
      continue;
    }

    if (ch === "?") {
      out += `<span class="tok-op">?</span>`;
      i++;
      continue;
    }

    out += escHtml(ch);
    i++;
  }

  return out;
}

export function highlightJs(src: string): string {
  const n = src.length;
  let i = 0;
  let out = "";

  while (i < n) {
    const ch = src[i];
    if (ch === "/" && src[i + 1] === "/") {
      const start = i;
      while (i < n && src[i] !== "\n") i++;
      out += `<span class="tok-cmt">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const q = ch;
      const start = i;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\" && i + 1 < n) i += 2;
        else i++;
      }
      if (i < n) i++;
      out += `<span class="tok-str">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }
    if (isDigit(ch)) {
      const start = i;
      while (i < n && (isDigit(src[i]) || src[i] === ".")) i++;
      out += `<span class="tok-num">${escHtml(src.slice(start, i))}</span>`;
      continue;
    }
    if (isIdentStart(ch) || ch === "$") {
      const start = i;
      while (i < n && (isIdentCont(src[i]) || src[i] === "$")) i++;
      const word = src.slice(start, i);
      if (JS_KEYWORDS.has(word)) {
        out += `<span class="tok-kw">${word}</span>`;
      } else if (src[i] === "(") {
        out += `<span class="tok-fn">${escHtml(word)}</span>`;
      } else {
        out += escHtml(word);
      }
      continue;
    }
    out += escHtml(ch);
    i++;
  }

  return out;
}
