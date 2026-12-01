/**
 * Zero-dependency stateful multi-line code syntax highlighter aligned with
 * Official Codex App 26.1120.6357.0 highlight.js 8 semantic token classes
 * (`53d8a5e17166.css` + `4ff0598cbb79.css @155882`):
 *
 * - hljs-comment   -> --color-codex-syntax-comment (italic)
 * - hljs-keyword   -> --color-codex-syntax-keyword
 * - hljs-literal   -> --color-codex-syntax-literal (numbers, literals, built_in)
 * - hljs-string    -> --color-codex-syntax-string  (strings, regexp, diff +)
 * - hljs-variable  -> --color-codex-syntax-variable (types, classes, $vars)
 * - hljs-attribute -> --color-codex-syntax-attribute (keys, attrs, CSS props, decorators)
 * - hljs-name      -> --color-codex-syntax-name    (tags, functions, preprocessor, diff @@)
 * - hljs-deletion  -> --color-codex-syntax-error   (diff -)
 */

export type HljsTokenClass =
  | "hljs-comment"
  | "hljs-keyword"
  | "hljs-literal"
  | "hljs-string"
  | "hljs-variable"
  | "hljs-attribute"
  | "hljs-name"
  | "hljs-deletion";

export interface HighlightedToken {
  text: string;
  className?: HljsTokenClass;
}

type LangFamily =
  | "plain"
  | "diff"
  | "js"
  | "rust"
  | "python"
  | "go"
  | "clike"
  | "shell"
  | "json"
  | "yaml"
  | "toml"
  | "xml"
  | "css"
  | "sql"
  | "markdown"
  | "dockerfile";

const LANG_FAMILY_MAP: Record<string, LangFamily> = {
  text: "plain",
  txt: "plain",
  plaintext: "plain",
  "": "plain",
  diff: "diff",
  patch: "diff",
  js: "js",
  javascript: "js",
  jsx: "js",
  mjs: "js",
  cjs: "js",
  ts: "js",
  typescript: "js",
  tsx: "js",
  mts: "js",
  cts: "js",
  rs: "rust",
  rust: "rust",
  py: "python",
  python: "python",
  pyi: "python",
  go: "go",
  golang: "go",
  c: "clike",
  h: "clike",
  cpp: "clike",
  cxx: "clike",
  cc: "clike",
  hpp: "clike",
  cs: "clike",
  csharp: "clike",
  java: "clike",
  kt: "clike",
  kotlin: "clike",
  swift: "clike",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  shell: "shell",
  ps1: "shell",
  pwsh: "shell",
  powershell: "shell",
  bat: "shell",
  cmd: "shell",
  json: "json",
  jsonc: "json",
  json5: "json",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  ini: "toml",
  cfg: "toml",
  html: "xml",
  htm: "xml",
  xml: "xml",
  svg: "xml",
  css: "css",
  scss: "css",
  sass: "css",
  less: "css",
  sql: "sql",
  md: "markdown",
  markdown: "markdown",
  mdx: "markdown",
  dockerfile: "dockerfile",
  docker: "dockerfile",
};

const KEYWORDS: Record<string, Set<string>> = {
  js: new Set([
    "async", "await", "break", "case", "catch", "class", "const", "continue",
    "debugger", "default", "delete", "do", "else", "enum", "export", "extends",
    "finally", "for", "from", "function", "get", "if", "implements", "import",
    "in", "instanceof", "interface", "keyof", "let", "namespace", "new", "of",
    "override", "private", "protected", "public", "readonly", "return", "satisfies",
    "set", "static", "super", "switch", "this", "throw", "try", "type", "typeof",
    "var", "void", "while", "with", "yield", "as", "is", "infer", "declare", "abstract",
  ]),
  rust: new Set([
    "as", "async", "await", "break", "const", "continue", "crate", "dyn", "else",
    "enum", "extern", "fn", "for", "if", "impl", "in", "let", "loop", "match",
    "mod", "move", "mut", "pub", "ref", "return", "self", "Self", "static",
    "struct", "super", "trait", "type", "unsafe", "use", "where", "while",
  ]),
  python: new Set([
    "and", "as", "assert", "async", "await", "break", "class", "continue", "def",
    "del", "elif", "else", "except", "finally", "for", "from", "global", "if",
    "import", "in", "is", "lambda", "match", "nonlocal", "not", "or", "pass",
    "raise", "return", "try", "while", "with", "yield", "case",
  ]),
  go: new Set([
    "break", "case", "chan", "const", "continue", "default", "defer", "else",
    "fallthrough", "for", "func", "go", "goto", "if", "import", "interface",
    "map", "package", "range", "return", "select", "struct", "switch", "type", "var",
  ]),
  clike: new Set([
    "abstract", "as", "async", "auto", "await", "break", "case", "catch", "class",
    "const", "constexpr", "continue", "default", "delete", "do", "else", "enum",
    "explicit", "extern", "final", "finally", "for", "friend", "func", "goto",
    "guard", "if", "implements", "import", "in", "inline", "interface", "internal",
    "let", "namespace", "new", "noexcept", "operator", "override", "package",
    "private", "protected", "public", "return", "sealed", "sizeof", "static",
    "struct", "super", "switch", "template", "this", "throw", "throws", "try",
    "typedef", "typename", "union", "using", "val", "var", "virtual", "void",
    "volatile", "where", "while",
  ]),
  shell: new Set([
    "if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while",
    "until", "case", "esac", "function", "return", "exit", "export", "local",
    "readonly", "unset", "set", "shift", "source", "param", "foreach", "switch",
    "try", "catch", "finally", "throw", "break", "continue",
  ]),
  sql: new Set([
    "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
    "DELETE", "CREATE", "ALTER", "DROP", "TABLE", "INDEX", "VIEW", "JOIN",
    "INNER", "LEFT", "RIGHT", "OUTER", "FULL", "CROSS", "ON", "AS", "AND",
    "OR", "NOT", "IN", "IS", "LIKE", "ILIKE", "BETWEEN", "EXISTS", "GROUP",
    "BY", "HAVING", "ORDER", "ASC", "DESC", "LIMIT", "OFFSET", "UNION", "ALL",
    "DISTINCT", "CASE", "WHEN", "THEN", "ELSE", "END", "WITH", "PRIMARY",
    "KEY", "FOREIGN", "REFERENCES", "DEFAULT", "CONSTRAINT", "UNIQUE",
  ]),
  dockerfile: new Set([
    "FROM", "AS", "RUN", "CMD", "LABEL", "EXPOSE", "ENV", "ADD", "COPY",
    "ENTRYPOINT", "VOLUME", "USER", "WORKDIR", "ARG", "ONBUILD", "STOPSIGNAL",
    "HEALTHCHECK", "SHELL",
  ]),
};

const LITERALS: Record<string, Set<string>> = {
  js: new Set(["true", "false", "null", "undefined", "NaN", "Infinity", "console", "Promise", "Array", "Object", "Map", "Set", "Error", "RegExp", "Math", "JSON", "Date"]),
  rust: new Set(["true", "false", "Some", "None", "Ok", "Err", "Option", "Result", "Vec", "String", "Box", "Arc", "Rc", "bool", "char", "str", "usize", "isize", "u8", "u16", "u32", "u64", "u128", "i8", "i16", "i32", "i64", "i128", "f32", "f64"]),
  python: new Set(["True", "False", "None", "self", "cls", "int", "str", "float", "bool", "list", "dict", "set", "tuple", "bytes", "len", "range", "print", "enumerate", "zip", "isinstance", "super"]),
  go: new Set(["true", "false", "nil", "iota", "error", "string", "bool", "byte", "rune", "int", "int8", "int16", "int32", "int64", "uint", "uint8", "uint16", "uint32", "uint64", "float32", "float64", "any", "make", "len", "cap", "append", "delete", "copy", "panic", "recover"]),
  clike: new Set(["true", "false", "null", "nullptr", "nil", "int", "long", "short", "char", "float", "double", "bool", "boolean", "byte", "unsigned", "signed", "size_t", "uint8_t", "uint32_t", "uint64_t", "int32_t", "int64_t", "string", "String"]),
  shell: new Set(["true", "false", "$true", "$false", "$null", "echo", "cd", "ls", "rm", "cp", "mv", "mkdir", "grep", "rg", "sed", "awk", "cat", "git", "npm", "npx", "node", "cargo", "pwsh", "curl"]),
  sql: new Set(["NULL", "TRUE", "FALSE", "COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE", "NOW", "INT", "INTEGER", "BIGINT", "TEXT", "VARCHAR", "BOOLEAN", "TIMESTAMP", "JSON", "JSONB"]),
};

interface MultilineState {
  mode: "normal" | "block-comment" | "xml-comment" | "triple-double" | "triple-single" | "template";
}

function pushToken(out: HighlightedToken[], text: string, className?: HljsTokenClass): void {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.className === className) {
    last.text += text;
  } else {
    out.push(className ? { text, className } : { text });
  }
}

function highlightDiffLine(line: string): HighlightedToken[] {
  if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff ") || line.startsWith("index ")) {
    return [{ text: line, className: "hljs-attribute" }];
  }
  if (line.startsWith("@@")) {
    return [{ text: line, className: "hljs-name" }];
  }
  if (line.startsWith("+")) {
    return [{ text: line, className: "hljs-string" }];
  }
  if (line.startsWith("-")) {
    return [{ text: line, className: "hljs-deletion" }];
  }
  return [{ text: line }];
}

function highlightJsonLine(line: string, state: MultilineState): HighlightedToken[] {
  const out: HighlightedToken[] = [];
  let i = 0;
  while (i < line.length) {
    if (state.mode === "block-comment") {
      const end = line.indexOf("*/", i);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (line.startsWith("//", i)) {
      pushToken(out, line.slice(i), "hljs-comment");
      return out;
    }
    if (line.startsWith("/*", i)) {
      state.mode = "block-comment";
      const end = line.indexOf("*/", i + 2);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === '"') { j++; break; }
        j++;
      }
      const str = line.slice(i, j);
      const rest = line.slice(j);
      const isKey = /^\s*:/.test(rest);
      pushToken(out, str, isKey ? "hljs-attribute" : "hljs-string");
      i = j;
      continue;
    }
    const num = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(line.slice(i));
    if (num && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      pushToken(out, num[0], "hljs-literal");
      i += num[0].length;
      continue;
    }
    const lit = /^(?:true|false|null)\b/.exec(line.slice(i));
    if (lit && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      pushToken(out, lit[0], "hljs-literal");
      i += lit[0].length;
      continue;
    }
    pushToken(out, line[i]);
    i++;
  }
  return out;
}

function highlightYamlOrTomlLine(line: string, isToml: boolean): HighlightedToken[] {
  const out: HighlightedToken[] = [];
  const trimmed = line.trimStart();
  if (trimmed.startsWith("#")) {
    return [{ text: line, className: "hljs-comment" }];
  }
  if (isToml && /^\s*\[+[^\]]+\]+\s*$/.test(line)) {
    return [{ text: line, className: "hljs-name" }];
  }
  const keyMatch = /^(\s*(?:-\s+)?)([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')(\s*[:=])(.*)$/.exec(line);
  if (keyMatch) {
    pushToken(out, keyMatch[1]);
    pushToken(out, keyMatch[2], "hljs-attribute");
    pushToken(out, keyMatch[3]);
    const val = keyMatch[4];
    const hashIdx = val.search(/\s+#/);
    const valPart = hashIdx >= 0 ? val.slice(0, hashIdx) : val;
    const commentPart = hashIdx >= 0 ? val.slice(hashIdx) : "";
    const trimmedVal = valPart.trim();
    if (/^(?:true|false|null|~|-?\d+(?:\.\d+)?)$/i.test(trimmedVal)) {
      pushToken(out, valPart, "hljs-literal");
    } else if (/^["'].*["']$/.test(trimmedVal)) {
      pushToken(out, valPart, "hljs-string");
    } else if (trimmedVal.length > 0) {
      pushToken(out, valPart, "hljs-string");
    } else {
      pushToken(out, valPart);
    }
    if (commentPart) pushToken(out, commentPart, "hljs-comment");
    return out;
  }
  return [{ text: line }];
}

function highlightXmlLine(line: string, state: MultilineState): HighlightedToken[] {
  const out: HighlightedToken[] = [];
  let i = 0;
  while (i < line.length) {
    if (state.mode === "xml-comment") {
      const end = line.indexOf("-->", i);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 3), "hljs-comment");
      state.mode = "normal";
      i = end + 3;
      continue;
    }
    if (line.startsWith("<!--", i)) {
      state.mode = "xml-comment";
      const end = line.indexOf("-->", i + 4);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 3), "hljs-comment");
      state.mode = "normal";
      i = end + 3;
      continue;
    }
    if (line[i] === "<") {
      const tagMatch = /^<\/?([A-Za-z][A-Za-z0-9:_-]*)/.exec(line.slice(i));
      if (tagMatch) {
        const prefixLen = tagMatch[0].startsWith("</") ? 2 : 1;
        pushToken(out, tagMatch[0].slice(0, prefixLen));
        pushToken(out, tagMatch[1], "hljs-name");
        i += tagMatch[0].length;
        // Scan attributes until '>'
        while (i < line.length && line[i] !== ">") {
          if (line[i] === '"' || line[i] === "'") {
            const q = line[i];
            let j = i + 1;
            while (j < line.length && line[j] !== q) j++;
            if (j < line.length) j++;
            pushToken(out, line.slice(i, j), "hljs-string");
            i = j;
            continue;
          }
          const attr = /^([A-Za-z_:][A-Za-z0-9_.:-]*)(?=\s*=)/.exec(line.slice(i));
          if (attr) {
            pushToken(out, attr[1], "hljs-attribute");
            i += attr[1].length;
            continue;
          }
          pushToken(out, line[i]);
          i++;
        }
        if (i < line.length && line[i] === ">") {
          pushToken(out, ">");
          i++;
        }
        continue;
      }
    }
    pushToken(out, line[i]);
    i++;
  }
  return out;
}

function highlightCssLine(line: string, state: MultilineState): HighlightedToken[] {
  const out: HighlightedToken[] = [];
  let i = 0;
  while (i < line.length) {
    if (state.mode === "block-comment") {
      const end = line.indexOf("*/", i);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (line.startsWith("/*", i)) {
      state.mode = "block-comment";
      const end = line.indexOf("*/", i + 2);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (line.startsWith("//", i)) {
      pushToken(out, line.slice(i), "hljs-comment");
      return out;
    }
    if (line[i] === '"' || line[i] === "'") {
      const q = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === q) { j++; break; }
        j++;
      }
      pushToken(out, line.slice(i, j), "hljs-string");
      i = j;
      continue;
    }
    const atRule = /^@[a-zA-Z-]+/.exec(line.slice(i));
    if (atRule) {
      pushToken(out, atRule[0], "hljs-keyword");
      i += atRule[0].length;
      continue;
    }
    const hexColor = /^#[0-9a-fA-F]{3,8}\b/.exec(line.slice(i));
    if (hexColor) {
      pushToken(out, hexColor[0], "hljs-literal");
      i += hexColor[0].length;
      continue;
    }
    const prop = /^(--?[a-zA-Z][a-zA-Z0-9-]*)(\s*:)/.exec(line.slice(i));
    if (prop && (i === 0 || /[\s{;]/.test(line[i - 1]))) {
      pushToken(out, prop[1], prop[1].startsWith("--") ? "hljs-variable" : "hljs-attribute");
      pushToken(out, prop[2]);
      i += prop[0].length;
      continue;
    }
    const selClass = /^\.[a-zA-Z_-][a-zA-Z0-9_-]*/.exec(line.slice(i));
    if (selClass && (i === 0 || /[\s,>+~(]/.test(line[i - 1]))) {
      pushToken(out, selClass[0], "hljs-variable");
      i += selClass[0].length;
      continue;
    }
    const numUnit = /^\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|ms|s|deg|fr)?\b/.exec(line.slice(i));
    if (numUnit && (i === 0 || !/[A-Za-z0-9_-]/.test(line[i - 1]))) {
      pushToken(out, numUnit[0], "hljs-literal");
      i += numUnit[0].length;
      continue;
    }
    pushToken(out, line[i]);
    i++;
  }
  return out;
}

function highlightMarkdownLine(line: string): HighlightedToken[] {
  if (/^\s*#{1,6}\s+/.test(line)) return [{ text: line, className: "hljs-attribute" }];
  if (/^\s*>\s?/.test(line)) return [{ text: line, className: "hljs-comment" }];
  if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
    const m = /^(\s*(?:[-*+]|\d+\.))(\s+.*)$/.exec(line);
    if (m) return [{ text: m[1], className: "hljs-name" }, { text: m[2] }];
  }
  return [{ text: line }];
}

function highlightCodeFamilyLine(
  line: string,
  family: Exclude<LangFamily, "plain" | "diff" | "json" | "yaml" | "toml" | "xml" | "css" | "markdown">,
  state: MultilineState
): HighlightedToken[] {
  const out: HighlightedToken[] = [];
  const hasSlashSlash = family === "js" || family === "rust" || family === "go" || family === "clike";
  const hasBlockComment = hasSlashSlash || family === "sql";
  const hasHashComment = family === "python" || family === "shell" || family === "dockerfile";
  const hasDashDashComment = family === "sql";
  const hasTripleQuotes = family === "python";
  const hasBacktickString = family === "js" || family === "go" || family === "shell";
  const kwSet = KEYWORDS[family] ?? new Set<string>();
  const litSet = LITERALS[family] ?? new Set<string>();

  let i = 0;
  while (i < line.length) {
    if (state.mode === "block-comment") {
      const end = line.indexOf("*/", i);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (state.mode === "triple-double" || state.mode === "triple-single") {
      const delim = state.mode === "triple-double" ? '"""' : "'''";
      const end = line.indexOf(delim, i);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-string");
        return out;
      }
      pushToken(out, line.slice(i, end + 3), "hljs-string");
      state.mode = "normal";
      i = end + 3;
      continue;
    }
    if (state.mode === "template") {
      let j = i;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === "`") {
          pushToken(out, line.slice(i, j + 1), "hljs-string");
          state.mode = "normal";
          i = j + 1;
          j = -1;
          break;
        }
        j++;
      }
      if (j !== -1) {
        pushToken(out, line.slice(i), "hljs-string");
        return out;
      }
      continue;
    }

    // Comments
    if (hasSlashSlash && line.startsWith("//", i)) {
      pushToken(out, line.slice(i), "hljs-comment");
      return out;
    }
    if (hasDashDashComment && line.startsWith("--", i)) {
      pushToken(out, line.slice(i), "hljs-comment");
      return out;
    }
    if (hasBlockComment && line.startsWith("/*", i)) {
      state.mode = "block-comment";
      const end = line.indexOf("*/", i + 2);
      if (end < 0) {
        pushToken(out, line.slice(i), "hljs-comment");
        return out;
      }
      pushToken(out, line.slice(i, end + 2), "hljs-comment");
      state.mode = "normal";
      i = end + 2;
      continue;
    }
    if (hasHashComment && line[i] === "#") {
      pushToken(out, line.slice(i), "hljs-comment");
      return out;
    }

    // C/C++ preprocessor directives (#include, #define) & Rust attributes (#[derive(...)])
    if ((family === "clike" || family === "rust") && line[i] === "#" && /^\s*$/.test(line.slice(0, i))) {
      const prep = family === "rust"
        ? /^#!?\[[^\]]*\]/.exec(line.slice(i))
        : /^#\s*[a-zA-Z_]\w*/.exec(line.slice(i));
      if (prep) {
        pushToken(out, prep[0], family === "rust" ? "hljs-attribute" : "hljs-name");
        i += prep[0].length;
        continue;
      }
    }

    // Python/TS decorators (@decorator)
    if ((family === "python" || family === "js" || family === "clike") && line[i] === "@") {
      const dec = /^@[A-Za-z_][A-Za-z0-9_.]*/.exec(line.slice(i));
      if (dec) {
        pushToken(out, dec[0], "hljs-attribute");
        i += dec[0].length;
        continue;
      }
    }

    // Triple-quoted strings (Python)
    if (hasTripleQuotes && (line.startsWith('"""', i) || line.startsWith("'''", i))) {
      const delim = line.slice(i, i + 3);
      const nextMode = delim === '"""' ? "triple-double" : "triple-single";
      const end = line.indexOf(delim, i + 3);
      if (end < 0) {
        state.mode = nextMode;
        pushToken(out, line.slice(i), "hljs-string");
        return out;
      }
      pushToken(out, line.slice(i, end + 3), "hljs-string");
      i = end + 3;
      continue;
    }

    // Backtick template / raw strings
    if (hasBacktickString && line[i] === "`") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === "`") {
          pushToken(out, line.slice(i, j + 1), "hljs-string");
          i = j + 1;
          j = -1;
          break;
        }
        j++;
      }
      if (j !== -1) {
        state.mode = "template";
        pushToken(out, line.slice(i), "hljs-string");
        return out;
      }
      continue;
    }

    // Single/double quoted strings (skip Rust lifetimes like 'a or 'static)
    if (line[i] === '"' || (line[i] === "'" && !(family === "rust" && /^'[a-zA-Z_][a-zA-Z0-9_]*(?!')/.test(line.slice(i))))) {
      const q = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) { j += 2; continue; }
        if (line[j] === q) { j++; break; }
        j++;
      }
      pushToken(out, line.slice(i, j), "hljs-string");
      i = j;
      continue;
    }

    // Rust lifetime ('a, 'static)
    if (family === "rust" && line[i] === "'") {
      const lt = /^'[a-zA-Z_][a-zA-Z0-9_]*/.exec(line.slice(i));
      if (lt) {
        pushToken(out, lt[0], "hljs-variable");
        i += lt[0].length;
        continue;
      }
    }

    // Shell variables ($VAR, ${VAR})
    if (family === "shell" && line[i] === "$") {
      const v = /^\$(?:\{[^}]+\}|[A-Za-z_][A-Za-z0-9_]*|[0-9?*@$#-])/.exec(line.slice(i));
      if (v) {
        pushToken(out, v[0], litSet.has(v[0].toLowerCase()) ? "hljs-literal" : "hljs-variable");
        i += v[0].length;
        continue;
      }
    }

    // Numbers (hex, binary, octal, float, suffix)
    const num = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?(?:n|u8|u16|u32|u64|usize|i32|i64|f32|f64)?)/.exec(
      line.slice(i)
    );
    if (num && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      pushToken(out, num[0], "hljs-literal");
      i += num[0].length;
      continue;
    }

    // Identifiers, keywords, literals, types, function calls
    const ident = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(line.slice(i));
    if (ident) {
      const word = ident[0];
      const lookup = family === "sql" || family === "dockerfile" ? word.toUpperCase() : word;
      let cls: HljsTokenClass | undefined;
      if (kwSet.has(lookup)) {
        cls = "hljs-keyword";
      } else if (litSet.has(lookup)) {
        cls = "hljs-literal";
      } else if (family === "rust" && line[i + word.length] === "!") {
        pushToken(out, word + "!", "hljs-name");
        i += word.length + 1;
        continue;
      } else if (line[i + word.length] === "(") {
        cls = "hljs-name";
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && word.length >= 2 && /[a-z]/.test(word)) {
        cls = "hljs-variable";
      }
      pushToken(out, word, cls);
      i += word.length;
      continue;
    }

    pushToken(out, line[i]);
    i++;
  }
  return out;
}

/**
 * Highlight multi-line source code into lines of `.hljs-*` semantic tokens.
 * Plain text / unrecognized empty languages return unstyled lines.
 */
export function highlightCodeLines(code: string, lang: string): HighlightedToken[][] {
  const normalized = (lang || "").trim().toLowerCase();
  const family = LANG_FAMILY_MAP[normalized] ?? (normalized ? "js" : "plain");
  const rawLines = code.split(/\r?\n/);

  if (family === "plain") {
    return rawLines.map((line) => (line ? [{ text: line }] : []));
  }
  if (family === "diff") {
    return rawLines.map(highlightDiffLine);
  }
  if (family === "markdown") {
    return rawLines.map(highlightMarkdownLine);
  }
  if (family === "yaml" || family === "toml") {
    return rawLines.map((line) => highlightYamlOrTomlLine(line, family === "toml"));
  }

  const state: MultilineState = { mode: "normal" };
  return rawLines.map((line) => {
    if (family === "json") return highlightJsonLine(line, state);
    if (family === "xml") return highlightXmlLine(line, state);
    if (family === "css") return highlightCssLine(line, state);
    return highlightCodeFamilyLine(line, family, state);
  });
}
