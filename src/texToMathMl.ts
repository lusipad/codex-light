/**
 * Zero-dependency LaTeX math -> HTML5 MathML Core compiler for WebView2 / Chromium.
 * Aligns with Official Codex App 26.1120.6357.0 `Rv71` + `rVvC::mJ` semantics:
 * - Renders `\(...\)`, `\[...\]`, `$$...$$`, and ```math fences
 * - Preserves `data-math-source` / `data-math-display` for copy fidelity
 * - Gracefully falls back (`ok: false`) on unsupported/malformed TeX macros without throwing
 */

export interface MathMlResult {
  ok: boolean;
  mathMl: string | null;
  source: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const GREEK_AND_SYMBOLS: Record<string, string> = {
  // Lowercase Greek
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ",
  rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ",
  phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  // Uppercase Greek
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
  Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  // Special identifiers
  infty: "∞", partial: "∂", nabla: "∇", ell: "ℓ", hbar: "ℏ",
  emptyset: "∅", varnothing: "∅", aleph: "ℵ", Re: "ℜ", Im: "ℑ", wp: "℘",
};

const OPERATORS: Record<string, string> = {
  pm: "±", mp: "∓", times: "×", cdot: "·", div: "÷", ast: "∗", star: "⋆",
  circ: "∘", bullet: "•", oplus: "⊕", otimes: "⊗", odot: "⊙",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠",
  approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝",
  ll: "≪", gg: "≫", prec: "≺", succ: "≻",
  to: "→", rightarrow: "→", gets: "←", leftarrow: "←",
  Rightarrow: "⇒", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔",
  longrightarrow: "⟶", longleftarrow: "⟵", Longrightarrow: "⟹", Longleftarrow: "⟸",
  iff: "⟺", implies: "⟹", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  forall: "∀", exists: "∃", nexists: "∄", in: "∈", notin: "∉", ni: "∋",
  subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇",
  cup: "∪", cap: "∩", setminus: "∖",
  land: "∧", wedge: "∧", lor: "∨", vee: "∨", lnot: "¬", neg: "¬",
  vdash: "⊢", models: "⊨", perp: "⊥", parallel: "∥", angle: "∠",
  ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", dots: "…",
  prime: "′", dagger: "†", ddagger: "‡", mid: "∣", colon: ":",
  langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
  "|": "‖", "{": "{", "}": "}", "%": "%", "_": "_", "&": "&", "#": "#", "$": "$",
};

const BIG_OPERATORS: Record<string, string> = {
  sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮",
  bigcup: "⋃", bigcap: "⋂", bigoplus: "⨁", bigotimes: "⨂", bigvee: "⋁", bigwedge: "⋀",
  lim: "lim", limsup: "lim sup", liminf: "lim inf", max: "max", min: "min", sup: "sup", inf: "inf",
  argmax: "arg max", argmin: "arg min",
};

const NAMED_FUNCTIONS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "coth", "log", "ln", "lg", "exp",
  "det", "dim", "gcd", "lcm", "ker", "arg", "deg", "hom", "Pr", "mod", "bmod",
]);

const ACCENTS: Record<string, string> = {
  hat: "^", widehat: "^", bar: "¯", overline: "¯", vec: "→", tilde: "~",
  widetilde: "~", dot: "˙", ddot: "¨", check: "ˇ", breve: "˘", acute: "´", grave: "`",
};

const BLACKBOARD_BOLD: Record<string, string> = {
  A: "𝔸", B: "𝔹", C: "ℂ", D: "𝔻", E: "𝔼", F: "𝔽", G: "𝔾", H: "ℍ",
  I: "𝕀", J: "𝕁", K: "𝕂", L: "𝕃", M: "𝕄", N: "ℕ", O: "𝕆", P: "ℙ",
  Q: "ℚ", R: "ℝ", S: "𝕊", T: "𝕋", U: "𝕌", V: "𝕍", W: "𝕎", X: "𝕏", Y: "𝕐", Z: "ℤ",
};

const SPACES: Record<string, string> = {
  ",": "0.167em", ":": "0.222em", ";": "0.278em", "!": "-0.167em",
  " ": "0.25em", quad: "1em", qquad: "2em", enspace: "0.5em", thinspace: "0.167em",
};

const UNSUPPORTED_MACROS = new Set([
  "newcommand", "renewcommand", "def", "let", "tikz", "usetikzlibrary",
  "includegraphics", "href", "url", "htmlClass", "htmlStyle",
]);

const MATRIX_DELIMITERS: Record<string, [string, string]> = {
  matrix: ["", ""],
  smallmatrix: ["", ""],
  pmatrix: ["(", ")"],
  bmatrix: ["[", "]"],
  Bmatrix: ["{", "}"],
  vmatrix: ["|", "|"],
  Vmatrix: ["‖", "‖"],
  cases: ["{", ""],
  dcases: ["{", ""],
};

class TexParser {
  private readonly src: string;
  private pos = 0;
  private readonly displayMode: boolean;
  public unsupported = false;

  constructor(src: string, displayMode: boolean) {
    this.src = src;
    this.displayMode = displayMode;
  }

  private skipSpaces(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos])) {
      this.pos++;
    }
  }

  private peek(): string {
    return this.src[this.pos] ?? "";
  }

  private readCommandName(): string {
    // Assumes current char is '\'
    this.pos++;
    if (this.pos >= this.src.length) return "";
    const ch = this.src[this.pos];
    if (!/[a-zA-Z]/.test(ch)) {
      this.pos++;
      return ch;
    }
    const start = this.pos;
    while (this.pos < this.src.length && /[a-zA-Z]/.test(this.src[this.pos])) {
      this.pos++;
    }
    return this.src.slice(start, this.pos);
  }

  private readBracedText(): string | null {
    this.skipSpaces();
    if (this.peek() !== "{") return null;
    this.pos++;
    let depth = 1;
    const start = this.pos;
    while (this.pos < this.src.length && depth > 0) {
      const ch = this.src[this.pos];
      if (ch === "\\" && this.pos + 1 < this.src.length) {
        this.pos += 2;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      this.pos++;
    }
    if (depth !== 0) {
      this.unsupported = true;
      return null;
    }
    return this.src.slice(start, this.pos - 1);
  }

  private readBracketArg(): string | null {
    this.skipSpaces();
    if (this.peek() !== "[") return null;
    this.pos++;
    let depth = 1;
    const start = this.pos;
    while (this.pos < this.src.length && depth > 0) {
      const ch = this.src[this.pos];
      if (ch === "[") depth++;
      else if (ch === "]") depth--;
      this.pos++;
    }
    if (depth !== 0) {
      this.unsupported = true;
      return null;
    }
    return this.src.slice(start, this.pos - 1);
  }

  private readDelimiter(): string {
    this.skipSpaces();
    const ch = this.peek();
    if (!ch) return "";
    if (ch === ".") {
      this.pos++;
      return "";
    }
    if (ch === "\\") {
      const cmd = this.readCommandName();
      if (cmd in OPERATORS) return OPERATORS[cmd];
      return cmd;
    }
    this.pos++;
    return ch;
  }

  public parseSequence(stopAt?: Set<string>): string {
    const items: string[] = [];
    while (this.pos < this.src.length) {
      this.skipSpaces();
      if (this.pos >= this.src.length) break;
      const ch = this.peek();
      if (ch === "}") break;
      if (stopAt?.has(ch)) break;
      if (ch === "\\" && (this.src.startsWith("\\right", this.pos) || this.src.startsWith("\\end{", this.pos) || this.src.startsWith("\\\\", this.pos))) {
        if (stopAt?.has("\\end") && this.src.startsWith("\\end{", this.pos)) break;
        if (stopAt?.has("\\right") && this.src.startsWith("\\right", this.pos)) break;
        if (stopAt?.has("\\\\") && this.src.startsWith("\\\\", this.pos)) break;
      }
      const atom = this.parseAtomWithScripts();
      if (atom) items.push(atom);
      if (this.unsupported) return "";
    }
    if (items.length === 0) return "";
    if (items.length === 1) return items[0];
    return `<mrow>${items.join("")}</mrow>`;
  }

  private parseGroupOrAtom(): string {
    this.skipSpaces();
    if (this.pos >= this.src.length) return "<mrow></mrow>";
    if (this.peek() === "{") {
      this.pos++;
      const inner = this.parseSequence();
      if (this.peek() === "}") {
        this.pos++;
      } else {
        this.unsupported = true;
      }
      return inner || "<mrow></mrow>";
    }
    return this.parsePrimary().node;
  }

  private parseAtomWithScripts(): string {
    const base = this.parsePrimary();
    if (!base.node || this.unsupported) return base.node;

    let sub: string | null = null;
    let sup: string | null = null;

    while (this.pos < this.src.length) {
      const saved = this.pos;
      this.skipSpaces();
      const ch = this.peek();
      if (ch === "_" && sub === null) {
        this.pos++;
        sub = this.parseGroupOrAtom();
      } else if (ch === "^" && sup === null) {
        this.pos++;
        sup = this.parseGroupOrAtom();
      } else if (ch === "'") {
        let primes = "";
        while (this.peek() === "'") {
          primes += "′";
          this.pos++;
        }
        const primeNode = `<mo>${primes}</mo>`;
        sup = sup ? `<mrow>${sup}${primeNode}</mrow>` : primeNode;
      } else {
        this.pos = saved;
        break;
      }
    }

    if (sub === null && sup === null) return base.node;
    const useUnderOver = this.displayMode && base.isBigOp;
    if (sub !== null && sup !== null) {
      return useUnderOver
        ? `<munderover>${base.node}${sub}${sup}</munderover>`
        : `<msubsup>${base.node}${sub}${sup}</msubsup>`;
    }
    if (sub !== null) {
      return useUnderOver ? `<munder>${base.node}${sub}</munder>` : `<msub>${base.node}${sub}</msub>`;
    }
    return useUnderOver ? `<mover>${base.node}${sup}</mover>` : `<msup>${base.node}${sup}</msup>`;
  }

  private parsePrimary(): { node: string; isBigOp: boolean } {
    this.skipSpaces();
    if (this.pos >= this.src.length) return { node: "", isBigOp: false };
    const ch = this.peek();

    if (ch === "{") {
      this.pos++;
      const inner = this.parseSequence();
      if (this.peek() === "}") this.pos++;
      else this.unsupported = true;
      return { node: inner || "<mrow></mrow>", isBigOp: false };
    }

    if (ch === "\\") {
      return this.parseCommand();
    }

    if (/[0-9]/.test(ch)) {
      const start = this.pos;
      while (this.pos < this.src.length && /[0-9.]/.test(this.src[this.pos])) {
        this.pos++;
      }
      return { node: `<mn>${escapeXml(this.src.slice(start, this.pos))}</mn>`, isBigOp: false };
    }

    if (/[a-zA-Z]/.test(ch)) {
      this.pos++;
      return { node: `<mi>${escapeXml(ch)}</mi>`, isBigOp: false };
    }

    // Operators & punctuation
    this.pos++;
    if (ch === "-") return { node: "<mo>−</mo>", isBigOp: false };
    return { node: `<mo>${escapeXml(ch)}</mo>`, isBigOp: false };
  }

  private parseCommand(): { node: string; isBigOp: boolean } {
    const cmd = this.readCommandName();
    if (!cmd) return { node: "", isBigOp: false };
    if (UNSUPPORTED_MACROS.has(cmd)) {
      this.unsupported = true;
      return { node: "", isBigOp: false };
    }

    if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac" || cmd === "cfrac") {
      const num = this.parseGroupOrAtom();
      const den = this.parseGroupOrAtom();
      return { node: `<mfrac>${num}${den}</mfrac>`, isBigOp: false };
    }

    if (cmd === "binom" || cmd === "dbinom" || cmd === "tbinom") {
      const top = this.parseGroupOrAtom();
      const bot = this.parseGroupOrAtom();
      return {
        node: `<mrow><mo>(</mo><mfrac linethickness="0">${top}${bot}</mfrac><mo>)</mo></mrow>`,
        isBigOp: false,
      };
    }

    if (cmd === "sqrt") {
      const index = this.readBracketArg();
      const body = this.parseGroupOrAtom();
      if (index != null) {
        const idxParser = new TexParser(index, false);
        const idxMl = idxParser.parseSequence() || `<mrow></mrow>`;
        if (idxParser.unsupported) {
          this.unsupported = true;
          return { node: "", isBigOp: false };
        }
        return { node: `<mroot>${body}${idxMl}</mroot>`, isBigOp: false };
      }
      return { node: `<msqrt>${body}</msqrt>`, isBigOp: false };
    }

    if (cmd === "left") {
      const openDelim = this.readDelimiter();
      const body = this.parseSequence(new Set(["\\right"]));
      let closeDelim = "";
      if (this.src.startsWith("\\right", this.pos)) {
        this.pos += "\\right".length;
        closeDelim = this.readDelimiter();
      }
      const openTag = openDelim ? `<mo stretchy="true">${escapeXml(openDelim)}</mo>` : "";
      const closeTag = closeDelim ? `<mo stretchy="true">${escapeXml(closeDelim)}</mo>` : "";
      return { node: `<mrow>${openTag}${body}${closeTag}</mrow>`, isBigOp: false };
    }

    if (cmd === "right") {
      const d = this.readDelimiter();
      return { node: d ? `<mo stretchy="true">${escapeXml(d)}</mo>` : "", isBigOp: false };
    }

    if (cmd === "text" || cmd === "textrm" || cmd === "textup" || cmd === "mbox" || cmd === "operatorname") {
      const raw = this.readBracedText();
      if (raw == null) return { node: "", isBigOp: false };
      return { node: `<mtext>${escapeXml(raw)}</mtext>`, isBigOp: false };
    }

    if (cmd === "mathrm" || cmd === "mathbf" || cmd === "textbf" || cmd === "mathit" || cmd === "mathsf" || cmd === "texttt" || cmd === "mathcal" || cmd === "boldsymbol" || cmd === "bm") {
      const inner = this.parseGroupOrAtom();
      const variant =
        cmd === "mathbf" || cmd === "textbf" || cmd === "boldsymbol" || cmd === "bm"
          ? "bold"
          : cmd === "mathit"
            ? "italic"
            : cmd === "mathsf"
              ? "sans-serif"
              : cmd === "texttt"
                ? "monospace"
                : cmd === "mathcal"
                  ? "script"
                  : "normal";
      return { node: `<mstyle mathvariant="${variant}">${inner}</mstyle>`, isBigOp: false };
    }

    if (cmd === "mathbb") {
      const raw = this.readBracedText();
      if (raw == null) return { node: "", isBigOp: false };
      const mapped = Array.from(raw)
        .map((c) => BLACKBOARD_BOLD[c] ?? c)
        .join("");
      return { node: `<mi mathvariant="normal">${escapeXml(mapped)}</mi>`, isBigOp: false };
    }

    if (cmd === "underline") {
      const body = this.parseGroupOrAtom();
      return { node: `<munder accentunder="true">${body}<mo stretchy="true">_</mo></munder>`, isBigOp: false };
    }

    if (cmd === "overbrace") {
      const body = this.parseGroupOrAtom();
      return { node: `<mover accent="true">${body}<mo stretchy="true">⏞</mo></mover>`, isBigOp: true };
    }

    if (cmd === "underbrace") {
      const body = this.parseGroupOrAtom();
      return { node: `<munder accentunder="true">${body}<mo stretchy="true">⏟</mo></munder>`, isBigOp: true };
    }

    if (cmd in ACCENTS) {
      const body = this.parseGroupOrAtom();
      return {
        node: `<mover accent="true">${body}<mo stretchy="true">${escapeXml(ACCENTS[cmd])}</mo></mover>`,
        isBigOp: false,
      };
    }

    if (cmd === "begin") {
      return this.parseEnvironment();
    }

    if (cmd === "limits" || cmd === "nolimits" || cmd === "displaystyle" || cmd === "textstyle" || cmd === "scriptstyle") {
      return { node: "", isBigOp: false };
    }

    if (cmd === "not") {
      const next = this.parsePrimary();
      if (next.node === "<mo>=</mo>") return { node: "<mo>≠</mo>", isBigOp: false };
      if (next.node === "<mo>∈</mo>") return { node: "<mo>∉</mo>", isBigOp: false };
      if (next.node === "<mo>⊂</mo>") return { node: "<mo>⊄</mo>", isBigOp: false };
      return { node: `<mrow><mo>¬</mo>${next.node}</mrow>`, isBigOp: false };
    }

    if (cmd === "pmod") {
      const body = this.parseGroupOrAtom();
      return { node: `<mrow><mspace width="0.5em"/><mo>(</mo><mi mathvariant="normal">mod</mi><mspace width="0.25em"/>${body}<mo>)</mo></mrow>`, isBigOp: false };
    }

    if (cmd in SPACES) {
      return { node: `<mspace width="${SPACES[cmd]}"/>`, isBigOp: false };
    }

    if (cmd in BIG_OPERATORS) {
      const op = BIG_OPERATORS[cmd];
      const tag = /^[a-z]/i.test(op) ? `<mi mathvariant="normal">${escapeXml(op)}</mi>` : `<mo largeop="true" movablelimits="true">${escapeXml(op)}</mo>`;
      return { node: tag, isBigOp: true };
    }

    if (NAMED_FUNCTIONS.has(cmd)) {
      return { node: `<mi mathvariant="normal">${escapeXml(cmd)}</mi>`, isBigOp: false };
    }

    if (cmd in GREEK_AND_SYMBOLS) {
      return { node: `<mi>${escapeXml(GREEK_AND_SYMBOLS[cmd])}</mi>`, isBigOp: false };
    }

    if (cmd in OPERATORS) {
      return { node: `<mo>${escapeXml(OPERATORS[cmd])}</mo>`, isBigOp: false };
    }

    if (cmd === "\\") {
      return { node: "<mspace linebreak=\"newline\"/>", isBigOp: false };
    }

    // Unknown complex TeX macro -> mark unsupported for clean raw fallback
    this.unsupported = true;
    return { node: "", isBigOp: false };
  }

  private parseEnvironment(): { node: string; isBigOp: boolean } {
    const env = this.readBracedText();
    if (!env) {
      this.unsupported = true;
      return { node: "", isBigOp: false };
    }
    // Optional column spec for array: \begin{array}{cc}
    if (env === "array") {
      this.readBracedText();
    }
    const supportedEnvs = new Set([
      ...Object.keys(MATRIX_DELIMITERS),
      "aligned", "align", "align*", "gather", "gather*", "array",
    ]);
    if (!supportedEnvs.has(env)) {
      this.unsupported = true;
      return { node: "", isBigOp: false };
    }

    const rows: string[][] = [];
    let currentRow: string[] = [];
    const stops = new Set(["&", "\\\\", "\\end"]);

    while (this.pos < this.src.length) {
      const cell = this.parseSequence(stops);
      if (this.unsupported) return { node: "", isBigOp: false };
      currentRow.push(cell);

      this.skipSpaces();
      if (this.src.startsWith("&", this.pos)) {
        this.pos++;
        continue;
      }
      if (this.src.startsWith("\\\\", this.pos)) {
        this.pos += 2;
        this.readBracketArg(); // optional \\[4pt]
        rows.push(currentRow);
        currentRow = [];
        continue;
      }
      if (this.src.startsWith("\\end{", this.pos)) {
        this.pos += "\\end".length;
        const endName = this.readBracedText();
        if (endName !== env) {
          this.unsupported = true;
          return { node: "", isBigOp: false };
        }
        if (currentRow.some((c) => c.length > 0) || rows.length === 0) {
          rows.push(currentRow);
        }
        break;
      }
      break;
    }

    const tableRows = rows
      .map((row) => `<mtr>${row.map((cell) => `<mtd>${cell}</mtd>`).join("")}</mtr>`)
      .join("");
    const table = `<mtable>${tableRows}</mtable>`;
    const delims = MATRIX_DELIMITERS[env];
    if (delims) {
      const [open, close] = delims;
      return {
        node: `<mrow>${open ? `<mo stretchy="true">${escapeXml(open)}</mo>` : ""}${table}${close ? `<mo stretchy="true">${escapeXml(close)}</mo>` : ""}</mrow>`,
        isBigOp: false,
      };
    }
    return { node: table, isBigOp: false };
  }
}

/**
 * Compile a LaTeX math expression into sanitized HTML5 MathML Core markup.
 * Returns `{ ok: false, mathMl: null, source }` on unsupported macros or parse failure
 * so callers can cleanly render the raw LaTeX source fallback.
 */
export function compileTexToMathMl(tex: string, displayMode: boolean): MathMlResult {
  const source = tex.trim();
  if (!source) {
    return { ok: false, mathMl: null, source };
  }
  try {
    const parser = new TexParser(source, displayMode);
    const body = parser.parseSequence();
    if (parser.unsupported || !body) {
      return { ok: false, mathMl: null, source };
    }
    const displayAttr = displayMode ? ' display="block"' : "";
    const mathMl = `<math xmlns="http://www.w3.org/1998/Math/MathML"${displayAttr}>${body}</math>`;
    return { ok: true, mathMl, source };
  } catch {
    return { ok: false, mathMl: null, source };
  }
}
