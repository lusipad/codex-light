import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
for (const ext of [".ts", ".tsx"]) {
  Module._extensions[ext] = (module, filename) => {
    const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    module._compile(result.outputText, filename);
  };
}
Module._extensions[".css"] = () => {};

const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const {
  parseMarkdownDocument,
  parseFileLinkTarget,
  parseTableCells,
  findProseHexColorSwatches,
  slugifyHeading,
} = require(fileURLToPath(new URL("../src/markdownParser.ts", import.meta.url)));

const { compileTexToMathMl } = require(fileURLToPath(
  new URL("../src/texToMathMl.ts", import.meta.url)
));

const { highlightCodeLines } = require(fileURLToPath(
  new URL("../src/codeSyntaxHighlight.ts", import.meta.url)
));

const { sanitizeCopiedNode } = require(fileURLToPath(
  new URL("../src/markdownCopy.ts", import.meta.url)
));

const { copyRichToClipboard } = require(fileURLToPath(
  new URL("../src/clipboard.ts", import.meta.url)
));

const {
  MarkdownView,
  sanitizeSvgForPreview,
  formatCodeLanguageLabel,
} = require(fileURLToPath(new URL("../src/components/MarkdownView.tsx", import.meta.url)));

const {
  LONG_PASTE_CHAR_THRESHOLD,
  PASTE_INLINE_RESTORE_MAX_CHARS,
  shouldCollapseLongPaste,
  canRestorePasteInline,
  findMentionRangesInText,
  tokenizeComposerText,
  applyAtomicBackspace,
  applyAtomicDelete,
  stepCaretAcrossMention,
  transformUrlPasteOverSelection,
  convertHtmlToMarkdownLite,
  applyInlineFormatAction,
} = require(fileURLToPath(new URL("../src/composerInlineTokens.ts", import.meta.url)));

const { ComposerRichInput } = require(fileURLToPath(
  new URL("../src/components/ComposerRichInput.tsx", import.meta.url)
));

const {
  ComposerContextQuoteChips,
  formatQuoteLineRange,
} = require(fileURLToPath(
  new URL("../src/components/ComposerContextQuoteChips.tsx", import.meta.url)
));

const { ThreadGoalBanner, getGoalSummaryLabel } = require(fileURLToPath(
  new URL("../src/components/ThreadGoalBanner.tsx", import.meta.url)
));

const composerSerial = require(fileURLToPath(
  new URL("../src/composerInputSerialization.ts", import.meta.url)
));

const composerKeymap = require(fileURLToPath(
  new URL("../src/composerKeymap.ts", import.meta.url)
));

const createElement = (type, props, ...children) => ({
  type,
  props: props ?? {},
  children: children.flat(Infinity),
});
const walk = (node) =>
  node && typeof node === "object" ? [node, ...(node.children ?? []).flatMap(walk)] : [];
const textOf = (node) =>
  node && typeof node === "object"
    ? (node.children ?? []).map(textOf).join("")
    : typeof node === "string" || typeof node === "number"
      ? String(node)
      : "";

function compileInteractive(filePath, extraRequires = {}) {
  const docListeners = new Map();
  let active = null;

  const makeState = () => ({ hooks: [], effects: [], cleanups: new Map(), cursor: 0 });
  const defaultInst = makeState();

  const stubReact = {
    createElement,
    Fragment: "fragment",
    memo: (fn) => fn,
    useId: () => "id-1",
    useRef(initial) {
      return (active.hooks[active.cursor++] ??= { current: initial });
    },
    useState(initial) {
      const inst = active;
      const idx = inst.cursor++;
      if (!(idx in inst.hooks)) inst.hooks[idx] = typeof initial === "function" ? initial() : initial;
      return [
        inst.hooks[idx],
        (next) => {
          inst.hooks[idx] = typeof next === "function" ? next(inst.hooks[idx]) : next;
        },
      ];
    },
    useMemo(factory, deps) {
      const inst = active;
      const idx = inst.cursor++;
      const prev = inst.hooks[idx];
      if (!prev || !deps || deps.some((v, i) => !Object.is(v, prev.deps[i]))) {
        inst.hooks[idx] = { deps: deps ?? [], value: factory() };
      }
      return inst.hooks[idx].value;
    },
    useEffect(cb, deps) {
      const inst = active;
      const idx = inst.cursor++;
      if (!inst.hooks[idx] || !deps || deps.some((v, i) => !Object.is(v, inst.hooks[idx][i]))) {
        inst.hooks[idx] = deps ?? [];
        inst.effects.push(() => {
          inst.cleanups.get(idx)?.();
          inst.cleanups.set(idx, cb());
        });
      }
    },
    useLayoutEffect(cb, deps) {
      stubReact.useEffect(cb, deps);
    },
    useCallback(fn) {
      return fn;
    },
  };
  stubReact.default = stubReact;

  const cache = new Map();
  const resolveLocal = (fromFile, specifier) => {
    const base = path.resolve(path.dirname(fromFile), specifier);
    for (const ext of ["", ".ts", ".tsx"]) {
      const candidate = base + ext;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
  };

  const runSandbox = (targetFile) => {
    if (cache.has(targetFile)) return cache.get(targetFile).exports;
    const mod = { exports: {} };
    cache.set(targetFile, mod);
    const src = fs.readFileSync(targetFile, "utf8");
    vm.runInNewContext(
      ts.transpileModule(src, {
        fileName: targetFile,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      }).outputText,
      {
        exports: mod.exports,
        console,
        setTimeout,
        clearTimeout,
        TextEncoder,
        TextDecoder,
        navigator: { language: "zh-CN" },
        requestAnimationFrame: (fn) => {
          fn();
          return 1;
        },
        cancelAnimationFrame: () => {},
        Node: class {},
        document: {
          body: {},
          activeElement: null,
          hasFocus: () => true,
          addEventListener(type, fn) {
            const set = docListeners.get(type) ?? new Set();
            set.add(fn);
            docListeners.set(type, set);
          },
          removeEventListener(type, fn) {
            docListeners.get(type)?.delete(fn);
          },
        },
        window: {
          innerWidth: 1280,
          innerHeight: 800,
          devicePixelRatio: 1,
          open() {},
          requestAnimationFrame: (fn) => {
            fn();
            return 1;
          },
          cancelAnimationFrame: () => {},
          addEventListener(type, fn) {
            const set = docListeners.get(`win:${type}`) ?? new Set();
            set.add(fn);
            docListeners.set(`win:${type}`, set);
          },
          removeEventListener(type, fn) {
            docListeners.get(`win:${type}`)?.delete(fn);
          },
        },
        ResizeObserver: class {
          observe() {}
          disconnect() {}
        },
        require(name) {
          if (name === "react") return stubReact;
          if (name === "react-dom") return { createPortal: (c) => c, flushSync: (f) => f() };
          if (name.endsWith(".css")) return {};
          if (name === "lucide-react") return new Proxy({}, { get: (_, k) => String(k) });
          if (name in extraRequires) return extraRequires[name];
          if (name.startsWith(".")) {
            const resolved = resolveLocal(targetFile, name);
            if (resolved) {
              if (resolved.endsWith(".ts")) return require(resolved);
              return runSandbox(resolved);
            }
          }
          throw new Error(`Unexpected require in ${targetFile}: ${name}`);
        },
      }
    );
    return mod.exports;
  };

  const exportsObj = runSandbox(path.resolve(filePath));
  const wrapInst = (inst) => ({
    exports: exportsObj,
    render(fn, props) {
      active = inst;
      inst.cursor = 0;
      const tree = fn(props);
      while (inst.effects.length) inst.effects.shift()();
      return tree;
    },
    createInstance: () => wrapInst(makeState()),
    dispatchDoc(type, event) {
      for (const fn of docListeners.get(type) ?? []) fn(event);
    },
    unmount() {
      for (const c of inst.cleanups.values()) c?.();
    },
  });
  return wrapInst(defaultInst);
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

// =========================================================================
// 1. Markdown AST Parser (`src/markdownParser.ts`)
// =========================================================================
await test("P12-MD01 nested lists (ul/ol/task) & repairOrderedLists merge", () => {
  const ast = parseMarkdownDocument(
    "1. 第一步：\n- 子项 A\n- 子项 B\n2. 第二步\n  - [x] 已完成\n  - [ ] 待办"
  );
  assert.equal(ast.length, 1, "repairOrderedLists merges split ordered list into one <ol>");
  assert.equal(ast[0].type, "list");
  assert.equal(ast[0].ordered, true);
  assert.equal(ast[0].items.length, 2);
  assert.equal(ast[0].items[0].children[1].type, "list", "sublist nested inside item 1");
  assert.equal(ast[0].items[0].children[1].items.length, 2);
  const taskSub = ast[0].items[1].children[1];
  assert.equal(taskSub.type, "list");
  assert.equal(taskSub.hasTasks, true);
  assert.equal(taskSub.items[0].checked, true);
  assert.equal(taskSub.items[1].checked, false);

  const html = renderToStaticMarkup(
    React.createElement(MarkdownView, {
      content: "- 一级\n  - 二级\n    - 三级\n- [x] 勾选任务",
    })
  );
  assert.equal((html.match(/<ul\b/g) || []).length, 3, "renders 3 nested <ul> levels");
  assert.match(html, /class="md-task-list-item"/);
  assert.match(html, /checked=""/);
});

await test("P12-MD02 nested blockquotes and GitHub Alerts", () => {
  const md = "> [!WARNING]\n> 外层警告\n> > 内层引用\n> > - 引用列表项";
  const ast = parseMarkdownDocument(md);
  assert.equal(ast.length, 1);
  assert.equal(ast[0].type, "blockquote");
  assert.equal(ast[0].alertType, "warning");
  assert.ok(ast[0].children.some((c) => c.type === "blockquote"), "contains nested blockquote");

  const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
  assert.equal((html.match(/<blockquote\b/g) || []).length, 2);
  assert.match(html, /md-alert-warning/);
  assert.match(html, />WARNING</);
});

await test("P12-MD03 <details>/<summary> collapsible blocks & fenced code immunity", () => {
  const md = [
    "<details open>",
    "<summary>展开详情</summary>",
    "",
    "- 条目 1",
    "",
    "</details>",
    "",
    "```html",
    "<details><summary>代码里的标签</summary>不应折叠</details>",
    "```",
  ].join("\n");
  const ast = parseMarkdownDocument(md);
  assert.equal(ast[0].type, "details");
  assert.equal(ast[0].open, true);
  assert.equal(ast[0].summary, "展开详情");
  assert.equal(ast[1].type, "code");
  assert.equal(ast[1].lang, "html");

  const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
  assert.equal((html.match(/<details\b/g) || []).length, 1, "code fence <details> must not render as live <details>");
  assert.match(html, /<summary class="md-details-summary">展开详情<\/summary>/);
});

await test("P12-MD04 Rv71 Math delimiters & strict non-matching of single $ ($PATH/$100/$skill)", () => {
  const md = [
    "行内公式 \\(E = mc^2\\) 与 $$\\alpha + \\beta$$",
    "",
    "\\[",
    "\\frac{a}{b} = \\sqrt{c}",
    "\\]",
    "",
    "```math",
    "\\sum_{i=1}^{n} i",
    "```",
    "",
    "环境变量 $PATH、价格 $100 到 $200、技能 $verify 绝不能解析为数学公式。",
  ].join("\n");
  const ast = parseMarkdownDocument(md);
  const inlineMaths = ast[0].children.filter((n) => n.type === "math");
  assert.equal(inlineMaths.length, 2);
  assert.equal(ast[1].type, "math");
  assert.equal(ast[2].type, "math");
  const lastPara = ast[3];
  assert.equal(lastPara.type, "paragraph");
  assert.equal(
    lastPara.children.filter((n) => n.type === "math").length,
    0,
    "single $ tokens ($PATH, $100, $200, $verify) must NEVER parse as math"
  );

  const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
  assert.match(html, /data-math-source="E = mc\^2"/);
  assert.match(html, /<mfrac>/);
  assert.match(html, /<munderover>/);
  assert.match(html, /\$PATH/);
  assert.match(html, /\$verify/);
});

await test("P12-MD05 escaped pipe \\| and backtick pipe inside GFM tables", () => {
  assert.deepEqual(parseTableCells("| `a | b` | c \\| d | plain |"), ["`a | b`", "c | d", "plain"]);
  const md = "| 表达式 | 说明 |\n| :--- | ---: |\n| `a | b` | 按位或 \\| 运算 |";
  const ast = parseMarkdownDocument(md);
  assert.equal(ast[0].type, "table");
  assert.equal(ast[0].headers.length, 2);
  assert.equal(ast[0].rows[0].length, 2);
  assert.deepEqual(ast[0].alignments, ["left", "right"]);
  assert.match(ast[0].rawMarkdown, /按位或/);
});

await test("P12-MD06 file citations 【path†L1-L7】 and Windows/POSIX file:/// parsing", () => {
  assert.deepEqual(parseFileLinkTarget("file:///D:/Repos/app/src/a.ts#L10-L20"), {
    path: "D:/Repos/app/src/a.ts",
    line: 10,
    endLine: 20,
    lineRangeLabel: "(lines 10-20)",
  });
  assert.deepEqual(parseFileLinkTarget("file:///Users/alice/app.ts#L5"), {
    path: "/Users/alice/app.ts",
    line: 5,
    endLine: undefined,
    lineRangeLabel: "(line 5)",
  });
  assert.equal(parseFileLinkTarget("file:///tmp/100%bad.ts").path, "/tmp/100%bad.ts");

  const ast = parseMarkdownDocument("参考 【src/formatter.ts†L1-L7】 和 【src/App.tsx†L42】");
  const cites = ast[0].children.filter((n) => n.type === "fileCitation");
  assert.equal(cites.length, 2);
  assert.equal(cites[0].path, "src/formatter.ts");
  assert.equal(cites[0].line, 1);
  assert.equal(cites[0].endLine, 7);
  assert.equal(cites[1].line, 42);
  assert.equal(cites[1].endLine, undefined);
});

await test("P12-MD07 jxg1 prose & inline-code hex swatches with PR/issue #123456 exclusion", () => {
  const proseMatches = findProseHexColorSwatches("主色 #181818，关联 PR #123456 与 issue #654321");
  assert.deepEqual(
    proseMatches.map((m) => m.hex),
    ["#181818"]
  );
  const html = renderToStaticMarkup(
    React.createElement(MarkdownView, {
      content: "正文颜色 #181818 与代码 `#ffffff`，但 PR #123456 与 issue `#654321` 无色块。",
    })
  );
  assert.match(html, /data-color-swatch="#181818"/);
  assert.match(html, /data-color-swatch="#ffffff"/);
  assert.doesNotMatch(html, /data-color-swatch="#123456"/);
  assert.doesNotMatch(html, /data-color-swatch="#654321"/);
});

await test("P12-MD08 GFM autolinks, balanced parens, <kbd>/<sub>/<sup>, heading slugs", () => {
  assert.equal(slugifyHeading("核心 API 指南 (v2)"), "核心-api-指南-v2");
  const md = [
    "## 核心 API 指南",
    "",
    "访问 https://en.wikipedia.org/wiki/Rust_(programming_language) 或按下 <kbd>Ctrl</kbd>+H<sub>2</sub>O<sup>+</sup>，跳转 [目录](#核心-api-指南)。",
  ].join("\n");
  const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
  assert.match(html, /id="核心-api-指南"/);
  assert.match(html, /href="https:\/\/en\.wikipedia\.org\/wiki\/Rust_\(programming_language\)"/);
  assert.match(html, /<kbd class="md-kbd">Ctrl<\/kbd>/);
  assert.match(html, /<sub>2<\/sub>/);
  assert.match(html, /<sup>\+<\/sup>/);
  // Hash anchor must NOT carry target="_blank"
  assert.match(html, /<a href="#核心-api-指南" class="inline-link md-anchor-link">目录<\/a>/);
});

// =========================================================================
// 2. TeX -> MathML Core (`src/texToMathMl.ts`)
// =========================================================================
await test("P12-MT01 compiles fractions, roots, scripts, Greek, accents, matrices, cases", () => {
  const quad = compileTexToMathMl("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", true);
  assert.equal(quad.ok, true);
  assert.match(quad.mathMl, /<math[^>]*display="block"/);
  assert.match(quad.mathMl, /<mfrac>/);
  assert.match(quad.mathMl, /<msqrt>/);
  assert.match(quad.mathMl, /±/);

  const cubeRoot = compileTexToMathMl("\\sqrt[3]{\\alpha_1 + \\beta^2}", false);
  assert.equal(cubeRoot.ok, true);
  assert.match(cubeRoot.mathMl, /<mroot>/);
  assert.match(cubeRoot.mathMl, /α/);

  const mat = compileTexToMathMl("\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} \\in \\mathbb{R}^{2 \\times 2}", true);
  assert.equal(mat.ok, true);
  assert.match(mat.mathMl, /<mtable>/);
  assert.match(mat.mathMl, /ℝ/);

  const cases = compileTexToMathMl("\\begin{cases} 1 & \\text{if } x > 0 \\\\ 0 & \\text{otherwise} \\end{cases}", true);
  assert.equal(cases.ok, true);
  assert.match(cases.mathMl, /<mtext>if <\/mtext>/);
});

await test("P12-MT02 unsupported macros & malformed TeX degrade cleanly without throwing", () => {
  const unsupported = compileTexToMathMl("\\tikz{\\draw (0,0) -- (1,1);}", true);
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.mathMl, null);

  const malformed = compileTexToMathMl("\\frac{1}{2", false);
  assert.equal(malformed.ok, false);

  const html = renderToStaticMarkup(
    React.createElement(MarkdownView, {
      content: "不可渲染公式 \\(\\unknownMacro{x}\\)",
    })
  );
  assert.match(html, /class="md-math-fallback"/);
  assert.match(html, /data-math-source="\\unknownMacro\{x\}"/);
});

// =========================================================================
// 3. Multi-Line Syntax Highlighting (`src/codeSyntaxHighlight.ts`)
// =========================================================================
await test("P12-HL01 cross-line block comments, Python triple quotes, JSON keys, Diff +/-/@@", () => {
  const tsLines = highlightCodeLines("/* line1\n * line2 */\nconst x = `tpl\nline2`;", "ts");
  assert.equal(tsLines[0][0].className, "hljs-comment");
  assert.equal(tsLines[1][0].className, "hljs-comment");
  assert.equal(tsLines[2].find((t) => t.text === "const").className, "hljs-keyword");
  assert.equal(tsLines[3][0].className, "hljs-string");

  const pyLines = highlightCodeLines('"""doc\nstill doc"""\ndef run():\n    return True', "python");
  assert.equal(pyLines[0][0].className, "hljs-string");
  assert.equal(pyLines[1][0].className, "hljs-string");
  assert.equal(pyLines[2].find((t) => t.text === "def").className, "hljs-keyword");
  assert.equal(pyLines[3].find((t) => t.text === "True").className, "hljs-literal");

  const jsonLines = highlightCodeLines('{"name": "codex", "count": 42}', "json");
  assert.equal(jsonLines[0].find((t) => t.text === '"name"').className, "hljs-attribute");
  assert.equal(jsonLines[0].find((t) => t.text === '"codex"').className, "hljs-string");
  assert.equal(jsonLines[0].find((t) => t.text === "42").className, "hljs-literal");

  const diffLines = highlightCodeLines("@@ -1,2 +1,2 @@\n-old\n+new", "diff");
  assert.equal(diffLines[0][0].className, "hljs-name");
  assert.equal(diffLines[1][0].className, "hljs-deletion");
  assert.equal(diffLines[2][0].className, "hljs-string");
});

await test("P12-HL02 non-comment # in C/Rust/CSS & Rust lifetimes", () => {
  const cLines = highlightCodeLines("#include <stdio.h>", "c");
  assert.equal(cLines[0][0].className, "hljs-name", "C #include is preprocessor, not comment");

  const rsLines = highlightCodeLines("#[derive(Debug)]\nfn f<'static>(s: &'static str) {}", "rust");
  assert.equal(rsLines[0][0].className, "hljs-attribute", "Rust #[derive] is attribute, not comment");
  assert.equal(rsLines[1].find((t) => t.text === "'static").className, "hljs-variable", "Rust lifetime is not a string");

  const cssLines = highlightCodeLines(".card { color: #ff00aa; }", "css");
  assert.equal(cssLines[0].find((t) => t.text === "#ff00aa").className, "hljs-literal", "CSS hex color is literal, not comment");
});

await test("P12-HL03 MarkdownView.css embeds all 8 Official Dark/Light syntax tokens & sticky header", () => {
  const css = fs.readFileSync("src/components/MarkdownView.css", "utf8");
  for (const hex of [
    "#9b9ba3", "#6e6e77",
    "#f8a6c8", "#ab4f7a",
    "#f1a275", "#ac4f23",
    "#83d197", "#3a843f",
    "#b897f4", "#643cae",
    "#f9dc78", "#b8802b",
    "#63a8f8", "#1f4e94",
    "#fca5a5", "#dc2626",
  ]) {
    assert.ok(css.includes(hex), `MarkdownView.css includes Official syntax color ${hex}`);
  }
  assert.match(css, /\.code-block-header[\s\S]*?position:\s*sticky;/);
});

// =========================================================================
// 4. MarkdownView Interactive Formats (SVG, Table, Citations, Images, User Code)
// =========================================================================
await test("P12-MV01 SVG XSS sanitizer strips active payloads; Mermaid renders honestly as source", () => {
  const dirtySvg =
    '<svg width="40" height="40" onload="alert(1)"><script>evil()</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(2)"><circle cx="20" cy="20" r="10" onclick="boom()"/></a></svg>';
  const uri = sanitizeSvgForPreview(dirtySvg);
  assert.ok(uri && uri.startsWith("data:image/svg+xml;charset=utf-8,"));
  const decoded = decodeURIComponent(uri.slice("data:image/svg+xml;charset=utf-8,".length));
  assert.doesNotMatch(decoded, /<script|foreignObject|onload|onclick|javascript:/i);
  assert.match(decoded, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(decoded, /<circle/);

  const svgHtml = renderToStaticMarkup(
    React.createElement(MarkdownView, { content: "```svg\n<svg><rect width=\"10\" height=\"10\"/></svg>\n```" })
  );
  assert.match(svgHtml, /aria-label="预览 SVG"/);

  assert.equal(formatCodeLanguageLabel("mermaid"), "Mermaid");
  const mermaidHtml = renderToStaticMarkup(
    React.createElement(MarkdownView, { content: "```mermaid\ngraph TD; A-->B;\n```" })
  );
  assert.match(mermaidHtml, />Mermaid</);
  assert.doesNotMatch(mermaidHtml, /预览 SVG/);
});

await test("P12-MV02 table renders 复制表格 (dual MIME) & 展开表格 (表格预览 dialog + Escape)", async () => {
  const copiedRich = [];
  const host = compileInteractive("src/components/MarkdownView.tsx", {
    "../clipboard": {
      copyTextToClipboard: async () => true,
      copyRichToClipboard: async (payload) => {
        copiedRich.push(payload);
        return true;
      },
    },
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
  });
  const md = "| 列 A | 列 B |\n| --- | --- |\n| 1 | 2 |";
  let tree = host.render(host.exports.MarkdownView, { content: md });
  const tableBlock = walk(tree).find((n) => typeof n.type === "function" && n.props?.block?.type === "table");
  assert.ok(tableBlock, "table rendered via MarkdownTableBlock");

  const tableHost = host.createInstance();
  // Render MarkdownTableBlock directly via SSR + interactive checks
  const ssrHtml = renderToStaticMarkup(React.createElement(MarkdownView, { content: md }));
  assert.match(ssrHtml, /aria-label="可滚动表格"/);
  assert.match(ssrHtml, /aria-label="复制表格"/);
  assert.match(ssrHtml, /aria-label="展开表格"/);

  // Interactive test on the extracted table component instance
  let tableTree = tableHost.render(tableBlock.type, tableBlock.props);
  const copyBtn = walk(tableTree).find((n) => n.props?.["data-table-action"] === "copy");
  const expandBtn = walk(tableTree).find((n) => n.props?.["data-table-action"] === "expand");
  assert.ok(copyBtn && expandBtn);
  copyBtn.props.onClick({ stopPropagation() {} });
  await Promise.resolve();
  assert.equal(copiedRich.length, 1);
  assert.match(copiedRich[0].plainText, /\| 列 A \| 列 B \|/);
  assert.match(copiedRich[0].htmlText, /<table><thead><tr><th/);

  expandBtn.props.onClick({ stopPropagation() {} });
  tableTree = tableHost.render(tableBlock.type, tableBlock.props);
  assert.ok(walk(tableTree).some((n) => n.props?.["aria-label"] === "表格预览"));
  assert.ok(walk(tableTree).some((n) => n.props?.["aria-label"] === "关闭表格预览"));
  tableHost.dispatchDoc("keydown", { key: "Escape", isComposing: false, keyCode: 27, preventDefault() {}, stopPropagation() {} });
  tableTree = tableHost.render(tableBlock.type, tableBlock.props);
  assert.equal(walk(tableTree).some((n) => n.props?.["aria-label"] === "表格预览"), false);

  host.unmount();
  tableHost.unmount();
});

await test("P12-MV03 file citation, @path code, Ctrl+Click external open & right-click context menu", async () => {
  const opened = [];
  const externalOpened = [];
  const revealed = [];
  const copied = [];
  const host = compileInteractive("src/components/MarkdownView.tsx", {
    "../clipboard": {
      copyTextToClipboard: async (t) => {
        copied.push(t);
        return true;
      },
      copyRichToClipboard: async () => true,
    },
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
  });
  const props = {
    content: "见 【src/formatter.ts†L1-L7】 与 `@src/App.tsx:42`",
    onOpenFile: (p, l, e) => opened.push({ p, l, e }),
    onOpenFileExternal: (p, l, e) => externalOpened.push({ p, l, e }),
    onRevealInExplorer: (p) => revealed.push(p),
    onReadFileContents: async (p) => `FILE:${p}`,
  };
  let tree = host.render(host.exports.MarkdownView, props);
  const citeBtn = walk(tree).find((n) => typeof n.props?.className === "string" && n.props.className.includes("md-file-citation"));
  const atCodeBtn = walk(tree).find((n) => n.props?.className === "inline-code clickable-code");
  assert.ok(citeBtn && atCodeBtn);
  assert.match(textOf(citeBtn), /formatter\.ts 第 1-7 行/);

  citeBtn.props.onClick({ ctrlKey: false, metaKey: false });
  citeBtn.props.onClick({ ctrlKey: true, metaKey: false });
  atCodeBtn.props.onClick({ ctrlKey: false, metaKey: false });
  assert.deepEqual(opened, [
    { p: "src/formatter.ts", l: 1, e: 7 },
    { p: "src/App.tsx", l: 42, e: undefined },
  ]);
  assert.deepEqual(externalOpened, [{ p: "src/formatter.ts", l: 1, e: 7 }]);

  // Right-click opens 4-item zh-CN context menu
  citeBtn.props.onContextMenu({ clientX: 120, clientY: 140, preventDefault() {}, stopPropagation() {} });
  tree = host.render(host.exports.MarkdownView, props);
  const items = walk(tree).filter((n) => n.props?.role === "menuitem");
  assert.deepEqual(items.map(textOf), ["打开文件", "复制路径", "复制文件内容", "在资源管理器中打开"]);

  // Click 复制文件内容
  items[2].props.onClick();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(copied, ["FILE:src/formatter.ts"]);

  // Re-open & click 在资源管理器中打开
  citeBtn.props.onContextMenu({ clientX: 120, clientY: 140, preventDefault() {}, stopPropagation() {} });
  tree = host.render(host.exports.MarkdownView, props);
  const items2 = walk(tree).filter((n) => n.props?.role === "menuitem");
  items2[3].props.onClick();
  assert.deepEqual(revealed, ["src/formatter.ts"]);
  host.unmount();
});

await test("P12-MV04 inline images open gallery ImageLightbox & user-message code uses compact SCxD <pre>", () => {
  const imgMd = "![图1](https://example.com/a.png) ![图2](https://example.com/b.png)";
  const html = renderToStaticMarkup(React.createElement(MarkdownView, { content: imgMd }));
  assert.match(html, /aria-label="打开图片预览"/);
  assert.match(html, /图像加载中/);

  const host = compileInteractive("src/components/MarkdownView.tsx", {
    "../clipboard": { copyTextToClipboard: async () => true, copyRichToClipboard: async () => true },
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
  });
  let tree = host.render(host.exports.MarkdownView, { content: imgMd });
  const imgNodes = walk(tree).filter((n) => typeof n.type === "function" && n.props?.galleryIndex !== undefined);
  assert.equal(imgNodes.length, 2);
  imgNodes[0].props.onOpenLightbox(0);
  tree = host.render(host.exports.MarkdownView, { content: imgMd });
  const lb = walk(tree).find((n) => n.type === "ImageLightbox");
  assert.ok(lb, "clicking inline image opens ImageLightbox");
  assert.equal(lb.props.src, "https://example.com/a.png");
  assert.equal(typeof lb.props.onNext, "function", "multi-image gallery wires next navigation");
  lb.props.onNext();
  tree = host.render(host.exports.MarkdownView, { content: imgMd });
  assert.equal(walk(tree).find((n) => n.type === "ImageLightbox").props.src, "https://example.com/b.png");
  host.unmount();

  const userCodeHtml = renderToStaticMarkup(
    React.createElement(MarkdownView, { content: "```ts\nconst a = 1;\n```", variant: "user-message" })
  );
  assert.match(userCodeHtml, /class="md-user-code-pre"/);
  assert.doesNotMatch(userCodeHtml, /code-block-header/);
});

// =========================================================================
// 5. Selection Copy Sanitizer (`src/markdownCopy.ts`) & Dual-MIME Clipboard (`src/clipboard.ts`)
// =========================================================================
await test("P12-CP01 sanitizeCopiedNode excludes chrome, restores LaTeX math, preserves code & tasks", () => {
  const el = (tag, attrs = {}, children = []) => ({
    nodeType: 1,
    tagName: tag.toUpperCase(),
    childNodes: children,
    classList: { contains: (c) => (attrs.class || "").split(/\s+/).includes(c) },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    checked: Boolean(attrs.checked),
    querySelector: (sel) => (sel === "code" ? children.find((c) => c.tagName === "CODE") ?? null : null),
    get textContent() {
      return children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join("");
    },
  });
  const txt = (v) => ({ nodeType: 3, nodeValue: v });

  const frag = {
    nodeType: 11,
    childNodes: [
      el("div", { "data-markdown-copy": "exclude" }, [txt("复制代码")]),
      el("p", {}, [
        txt("公式 "),
        el("span", { "data-math-source": "a^2 + b^2", "data-math-display": "false" }, [txt("rendered")]),
      ]),
      el("div", { "data-math-source": "\\frac{1}{2}", "data-math-display": "true" }, [txt("rendered-block")]),
      el("div", { "data-markdown-copy": "code-block", "data-language": "ts", "data-markdown-copy-text": "const x = 1;" }, [
        el("div", { "data-markdown-copy": "exclude" }, [txt("TypeScript")]),
        el("code", {}, [txt("const x = 1;")]),
      ]),
      el("ul", {}, [
        el("li", {}, [el("input", { type: "checkbox", checked: true }), txt("已完成")]),
        el("li", {}, [el("input", { type: "checkbox" }), txt("未完成")]),
      ]),
    ],
  };

  const payload = sanitizeCopiedNode(frag);
  assert.ok(payload);
  assert.doesNotMatch(payload.plainText, /复制代码|TypeScript/);
  assert.match(payload.plainText, /公式 \\\(a\^2 \+ b\^2\\\)/);
  assert.match(payload.plainText, /\$\$\n\\frac\{1\}\{2\}\n\$\$/);
  assert.match(payload.plainText, /```ts\nconst x = 1;\n```/);
  assert.match(payload.plainText, /\[x\] 已完成/);
  assert.match(payload.plainText, /\[ \] 未完成/);
  assert.match(payload.htmlText, /<pre dir="ltr"><code data-language="ts">const x = 1;<\/code><\/pre>/);
});

await test("P12-CP02 copyRichToClipboard writes dual-MIME ClipboardItem and safely falls back", async () => {
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const prevItem = Object.getOwnPropertyDescriptor(globalThis, "ClipboardItem");
  const written = [];
  const plainFallback = [];
  try {
    class MockClipboardItem {
      constructor(items) {
        this.items = items;
      }
    }
    Object.defineProperty(globalThis, "ClipboardItem", { configurable: true, value: MockClipboardItem });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          write: async (items) => {
            written.push(items);
          },
          writeText: async (text) => {
            plainFallback.push(text);
          },
        },
      },
    });

    const ok1 = await copyRichToClipboard({ plainText: "| a |", htmlText: "<table></table>" });
    assert.equal(ok1, true);
    assert.equal(written.length, 1);
    assert.ok(written[0][0].items["text/plain"] instanceof Blob);
    assert.ok(written[0][0].items["text/html"] instanceof Blob);

    // When clipboard.write rejects -> falls back to writeText(plainText)
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          write: async () => {
            throw new Error("denied");
          },
          writeText: async (text) => {
            plainFallback.push(text);
          },
        },
      },
    });
    const ok2 = await copyRichToClipboard({ plainText: "fallback text", htmlText: "<p>x</p>" });
    assert.equal(ok2, true);
    assert.deepEqual(plainFallback, ["fallback text"]);
  } finally {
    if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
    else delete globalThis.navigator;
    if (prevItem) Object.defineProperty(globalThis, "ClipboardItem", prevItem);
    else delete globalThis.ClipboardItem;
  }
});

// =========================================================================
// 6. Input Format Modules (`composerInlineTokens`, `ComposerRichInput`, `ComposerContextQuoteChips`, `ThreadGoalBanner`, `GeneratedImageCard`)
// =========================================================================
await test("P12-IN01 Official paste thresholds (5000 / 25000)", () => {
  assert.equal(LONG_PASTE_CHAR_THRESHOLD, 5000);
  assert.equal(PASTE_INLINE_RESTORE_MAX_CHARS, 25000);
  assert.equal(shouldCollapseLongPaste("a".repeat(4999)), false);
  assert.equal(shouldCollapseLongPaste("a".repeat(5000)), true);
  assert.equal(canRestorePasteInline("a".repeat(5000)), true);
  assert.equal(canRestorePasteInline("a".repeat(25000)), true);
  assert.equal(canRestorePasteInline("a".repeat(25001)), false);
});

await test("P12-IN02 atomic mention chip ranges, Backspace, Delete & Arrow jump", () => {
  const mentions = [
    { kind: "file", token: "@src/App.tsx", label: "App.tsx", path: "src/App.tsx" },
    { kind: "skill", token: "$verify", label: "verify" },
  ];
  const text = "检查 @src/App.tsx 并运行 $verify";
  const ranges = findMentionRangesInText(text, mentions);
  assert.equal(ranges.length, 2);
  assert.equal(text.slice(ranges[0].start, ranges[0].end), "@src/App.tsx");
  assert.equal(text.slice(ranges[1].start, ranges[1].end), "$verify");

  const segs = tokenizeComposerText(text, mentions);
  assert.deepEqual(segs.map((s) => s.type), ["text", "mention", "text", "mention"]);

  // Single Backspace at end of @src/App.tsx deletes whole chip
  const bs = applyAtomicBackspace(text, ranges[0].end, ranges[0].end, mentions);
  assert.equal(bs.handled, true);
  assert.equal(bs.nextText, "检查  并运行 $verify");
  assert.equal(bs.nextCaret, ranges[0].start);
  assert.equal(bs.removedMention.token, "@src/App.tsx");

  // Single Delete at start of $verify deletes whole chip
  const del = applyAtomicDelete(text, ranges[1].start, ranges[1].start, mentions);
  assert.equal(del.handled, true);
  assert.equal(del.nextText, "检查 @src/App.tsx 并运行 ");

  // Arrow jump skips across atomic chip
  assert.equal(stepCaretAcrossMention(text, ranges[0].end, "left", mentions), ranges[0].start);
  assert.equal(stepCaretAcrossMention(text, ranges[0].start, "right", mentions), ranges[0].end);
});

await test("P12-IN03 URL paste over selection & HTML->Markdown paste sanitizer", () => {
  const urlRes = transformUrlPasteOverSelection("查看 官方文档 详情", 3, 7, "https://openai.com/codex");
  assert.equal(urlRes.handled, true);
  assert.equal(urlRes.nextText, "查看 [官方文档](https://openai.com/codex) 详情");

  // Pasting non-URL or pasting over existing URL should not wrap
  assert.equal(transformUrlPasteOverSelection("查看 文档", 3, 5, "plain text").handled, false);
  assert.equal(transformUrlPasteOverSelection("https://a.com", 0, 13, "https://b.com").handled, false);

  const md = convertHtmlToMarkdownLite(
    '<h2>标题</h2><p><strong>加粗</strong> <em>斜体</em> <code>fn()</code> <a href="https://example.com">链接</a> <a href="javascript:alert(1)">危险</a></p><ul><li>一</li><li>二</li></ul><script>evil()</script>'
  );
  assert.match(md, /## 标题/);
  assert.match(md, /\*\*加粗\*\* \*斜体\* `fn\(\)` \[链接\]\(https:\/\/example\.com\) 危险/);
  assert.match(md, /- 一\n- 二/);
  assert.doesNotMatch(md, /javascript:|evil\(\)/);
});

await test("P12-IN04 inline formatting shortcuts (Ctrl+B/I/`, list continuation & exit, Tab indent/outdent)", () => {
  const b1 = applyInlineFormatAction("hello world", 6, 11, "bold");
  assert.equal(b1.nextText, "hello **world**");
  // Toggling bold again unwraps cleanly
  const b2 = applyInlineFormatAction(b1.nextText, b1.selectionStart, b1.selectionEnd, "bold");
  assert.equal(b2.nextText, "hello world");

  assert.equal(applyInlineFormatAction("abc", 0, 3, "italic").nextText, "*abc*");
  assert.equal(applyInlineFormatAction("abc", 0, 3, "code").nextText, "`abc`");

  // List continuation
  const contUl = applyInlineFormatAction("- 第一项", 5, 5, "listContinue");
  assert.equal(contUl.handled, true);
  assert.equal(contUl.nextText, "- 第一项\n- ");

  const contOl = applyInlineFormatAction("1. 第一步", 6, 6, "listContinue");
  assert.equal(contOl.nextText, "1. 第一步\n2. ");

  const contTask = applyInlineFormatAction("- [x] 完成", 8, 8, "listContinue");
  assert.equal(contTask.nextText, "- [x] 完成\n- [ ] ");

  // Empty list item exits list
  const exitEmpty = applyInlineFormatAction("- 第一项\n- ", 8, 8, "listContinue");
  assert.equal(exitEmpty.handled, true);
  assert.equal(exitEmpty.nextText, "- 第一项\n");

  // Indent / outdent on list lines only
  const ind = applyInlineFormatAction("- item", 4, 4, "indent");
  assert.equal(ind.handled, true);
  assert.equal(ind.nextText, "  - item");
  const out = applyInlineFormatAction("  - item", 6, 6, "outdent");
  assert.equal(out.handled, true);
  assert.equal(out.nextText, "- item");
  assert.equal(applyInlineFormatAction("plain text", 3, 3, "indent").handled, false);
});

await test("P12-IN05 ComposerRichInput atomic chips, IME guard, long paste, URL paste & plainTextMode", () => {
  const mentions = [{ kind: "file", token: "@src/App.tsx", label: "App.tsx" }];
  const ssrRich = renderToStaticMarkup(
    React.createElement(ComposerRichInput, {
      value: "修复 @src/App.tsx 颜色 #181818 及 PR #123456",
      mentions,
      onChange() {},
    })
  );
  assert.match(ssrRich, /data-mention-token="@src\/App\.tsx"/);
  assert.match(ssrRich, /data-color-swatch="#181818"/);
  assert.doesNotMatch(ssrRich, /data-color-swatch="#123456"/);

  const ssrPlain = renderToStaticMarkup(
    React.createElement(ComposerRichInput, {
      value: "修复 @src/App.tsx",
      mentions,
      plainTextMode: true,
      onChange() {},
    })
  );
  assert.match(ssrPlain, /is-plain-text/);
  assert.doesNotMatch(ssrPlain, /data-mention-token/);

  const changes = [];
  const longPastes = [];
  let submits = 0;
  const host = compileInteractive("src/components/ComposerRichInput.tsx");
  const props = {
    value: "检查 @src/App.tsx",
    mentions,
    onChange: (next) => changes.push(next),
    onSubmit: () => {
      submits += 1;
    },
    onLongPaste: (text) => longPastes.push(text.length),
  };
  const tree = host.render(host.exports.ComposerRichInput, props);
  const ta = walk(tree).find((n) => n.type === "textarea");
  assert.ok(ta);

  // IME composing Enter & Backspace MUST be ignored
  ta.props.onCompositionStart();
  ta.props.onKeyDown({
    key: "Enter",
    shiftKey: false,
    currentTarget: { selectionStart: props.value.length, selectionEnd: props.value.length },
    nativeEvent: { isComposing: true, keyCode: 229 },
    preventDefault() {},
  });
  ta.props.onKeyDown({
    key: "Backspace",
    currentTarget: { selectionStart: props.value.length, selectionEnd: props.value.length },
    nativeEvent: { isComposing: true, keyCode: 229 },
    preventDefault() {},
  });
  assert.equal(submits, 0, "IME Enter must not submit");
  assert.equal(changes.length, 0, "IME Backspace must not delete chip");
  ta.props.onCompositionEnd();

  // Non-composing Backspace deletes entire @src/App.tsx atomically
  ta.props.onKeyDown({
    key: "Backspace",
    currentTarget: { selectionStart: props.value.length, selectionEnd: props.value.length },
    nativeEvent: { isComposing: false, keyCode: 8 },
    preventDefault() {},
  });
  assert.deepEqual(changes, ["检查 "]);

  // Long paste >= 5000 invokes onLongPaste
  let prevented = 0;
  ta.props.onPaste({
    currentTarget: { selectionStart: 0, selectionEnd: 0 },
    clipboardData: {
      getData: (t) => (t === "text/plain" ? "x".repeat(5000) : ""),
    },
    preventDefault() {
      prevented += 1;
    },
  });
  assert.equal(prevented, 1);
  assert.deepEqual(longPastes, [5000]);
  host.unmount();
});

await test("P12-IN06 ComposerContextQuoteChips renders Diff comments & Selected text chips with zh-CN copy", () => {
  assert.equal(formatQuoteLineRange(42), "第 42 行");
  assert.equal(formatQuoteLineRange(10, 15), "第 10–15 行");

  const html = renderToStaticMarkup(
    React.createElement(ComposerContextQuoteChips, {
      diffComments: [
        { id: "c1", filePath: "src/App.tsx", startLine: 10, endLine: 15, comment: "检查空值" },
        { id: "c2", filePath: "src/main.ts", startLine: 3, comment: "类型收窄" },
      ],
      onRemoveDiffComment() {},
      onRemoveAllDiffComments() {},
      selectedTexts: [{ id: "s1", selectedText: "选中的片段" }],
      onRemoveSelectedText() {},
      onRemoveAllSelectedTexts() {},
    })
  );
  assert.match(html, />2 个评论</);
  assert.match(html, /aria-label="移除评论附件"/);
  assert.match(html, />选项</);
  assert.match(html, /aria-label="移除所选文本附件"/);

  const multiSelHtml = renderToStaticMarkup(
    React.createElement(ComposerContextQuoteChips, {
      selectedTexts: [
        { id: "s1", selectedText: "片段 A" },
        { id: "s2", selectedText: "片段 B" },
      ],
      onRemoveSelectedText() {},
      onRemoveAllSelectedTexts() {},
    })
  );
  assert.match(multiSelHtml, />2 个已选文本片段</);

  const edited = [];
  const host = compileInteractive("src/components/ComposerContextQuoteChips.tsx");
  const props = {
    items: [{ id: "s1", selectedText: "待审查段落", comment: "初稿" }],
    onRemoveItem() {},
    onRemoveAll() {},
    onUpdateComment: (id, val) => edited.push({ id, val }),
  };
  let tree = host.render(host.exports.ComposerSelectedTextChip, props);
  walk(tree).find((n) => n.props?.className === "composer-context-chip-trigger").props.onClick();
  tree = host.render(host.exports.ComposerSelectedTextChip, props);
  assert.match(textOf(tree), /所选文本：/);
  assert.match(textOf(tree), /用户评论：/);
  const input = walk(tree).find((n) => n.type === "input");
  assert.ok(input);
  input.props.onChange({ target: { value: "补充说明" } });
  assert.deepEqual(edited, [{ id: "s1", val: "补充说明" }]);
  host.unmount();
});

await test("P12-IN07 ThreadGoalBanner renders Official 26.1120 zh-CN labels, tooltips & token progress", () => {
  assert.equal(getGoalSummaryLabel("active"), "进行中的目标");
  assert.equal(getGoalSummaryLabel("paused"), "已暂停的目标");
  assert.equal(getGoalSummaryLabel("blocked"), "目标已停滞");
  assert.equal(getGoalSummaryLabel("usageLimited"), "目标使用受限");
  assert.equal(getGoalSummaryLabel("budgetLimited"), "目标受限");
  assert.equal(getGoalSummaryLabel("complete"), "已达成目标");

  const activeHtml = renderToStaticMarkup(
    React.createElement(ThreadGoalBanner, {
      goal: {
        threadId: "t1",
        objective: "完成 P12 格式交互对齐",
        status: "active",
        tokensUsed: 12500,
        tokenBudget: 100000,
        timeUsedSeconds: 45,
        createdAt: 1,
        updatedAt: 2,
      },
      onEdit() {},
      onTogglePause() {},
      onClear() {},
    })
  );
  assert.match(activeHtml, /进行中的目标/);
  assert.match(activeHtml, /12\.5K \/ 100\.0K/);
  assert.match(activeHtml, /aria-label="编辑目标"/);
  assert.match(activeHtml, /aria-label="暂停目标"/);
  assert.match(activeHtml, /aria-label="清除目标"/);
  assert.doesNotMatch(activeHtml, /Pursuing goal|Edit goal|Pause goal|Clear goal/);

  const pausedHtml = renderToStaticMarkup(
    React.createElement(ThreadGoalBanner, {
      goal: {
        threadId: "t1",
        objective: "暂停测试",
        status: "paused",
        tokensUsed: 0,
        tokenBudget: null,
        timeUsedSeconds: 0,
        createdAt: 1,
        updatedAt: 2,
      },
      onEdit() {},
      onTogglePause() {},
      onClear() {},
    })
  );
  assert.match(pausedHtml, /已暂停的目标/);
  assert.match(pausedHtml, /aria-label="恢复目标"/);
});

await test("P12-IN08 GeneratedImageCard opens ImageLightbox when clicked", () => {
  const host = compileInteractive("src/components/GeneratedImageCard.tsx", {
    "../imageSave": { saveGeneratedImageBytes: async () => null },
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
  });
  const props = {
    item: {
      id: "img-1",
      type: "imageGeneration",
      status: "completed",
      revisedPrompt: "夕阳下的海面",
      result: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
    },
  };
  let tree = host.render(host.exports.GeneratedImageCard, props);
  const trigger = walk(tree).find((n) => n.props?.["aria-label"] === "打开图片预览");
  assert.ok(trigger, "GeneratedImageCard image is wrapped in clickable lightbox trigger");
  trigger.props.onClick();
  tree = host.render(host.exports.GeneratedImageCard, props);
  const lb = walk(tree).find((n) => n.type === "ImageLightbox");
  assert.ok(lb, "clicking GeneratedImageCard opens ImageLightbox");
  assert.equal(lb.props.title, "夕阳下的海面");
  host.unmount();
});

// =========================================================================
// 7. Phase 1B: composerInputSerialization, composerKeymap (IN-10/IN-03), ComposerAttachmentChip
// =========================================================================
await test("P12-1B-01 composerInputSerialization 5000/25000 thresholds, SkillUserInput preservation, DiffComments & SelectedText reuse", () => {
  assert.equal(composerSerial.LONG_PASTE_CHAR_THRESHOLD, 5000);
  assert.equal(composerSerial.PASTE_INLINE_RESTORE_MAX_CHARS, 25000);
  assert.equal(composerSerial.shouldConvertPasteToChip("a".repeat(4999)), false);
  assert.equal(composerSerial.shouldConvertPasteToChip("line\n".repeat(85)), false, "85 short lines (<5000 chars) must not collapse");
  assert.equal(composerSerial.shouldConvertPasteToChip("a".repeat(5000)), true);
  assert.equal(composerSerial.canRestorePasteInline(25000), true);
  assert.equal(composerSerial.canRestorePasteInline(25001), false);

  const chip = composerSerial.createPastedTextChip("   首行标题预览   \n第二行正文", { id: "p-1", createdAt: 1 });
  assert.equal(chip.firstLinePreview, "首行标题预览");
  assert.equal(chip.preview, "首行标题预览");

  const inputs = composerSerial.buildComposerTurnInput({
    text: "请配合 $verify 检查变更",
    attachedFiles: [
      { id: "d1", name: "components", path: "D:/repo/src/components", kind: "directory" },
    ],
    trackedMentions: [
      { kind: "skill", token: "$verify", name: "verify", path: "D:/home/.codex/skills/verify/SKILL.md" },
    ],
    diffCommentAttachments: [
      {
        id: "c1",
        filePath: "src/App.tsx",
        startLine: 10,
        endLine: 14,
        comment: "请处理空值",
        codeExcerpt: "const x = foo();",
      },
    ],
    selectedTextAttachments: [
      { id: "s1", text: "选中段落内容", source: { kind: "response" } },
    ],
  });
  assert.equal(inputs[0].type, "text");
  assert.match(inputs[0].text, /^# Selected text:/);
  assert.match(inputs[0].text, /## Selection 1\n选中段落内容/);
  assert.match(inputs[0].text, /## My request:/);
  assert.match(inputs[0].text, /# Diff comments:/);
  assert.match(inputs[0].text, /## Comment 1: src\/App\.tsx \(L10-L14\)/);
  assert.match(inputs[0].text, /\[\$verify\]\(D:\/home\/\.codex\/skills\/verify\/SKILL\.md\)/);
  assert.deepEqual(inputs.slice(1), [
    { type: "mention", name: "components", path: "D:/repo/src/components" },
    { type: "skill", name: "verify", path: "D:/home/.codex/skills/verify/SKILL.md" },
  ]);
});

await test("P12-1B-02 composerKeymap IN-10 empty-only Plan Backspace exit & IN-03 inline format shortcuts + IME guard", () => {
  const baseCtx = {
    isComposing: false,
    isDictating: false,
    hasOpenPopover: false,
    hasAutocomplete: false,
    isStreaming: false,
    cloudActive: false,
    submissionDisabled: false,
    composerEnterBehavior: "enter",
    followUpMode: "steer",
    promptInput: "已有草稿",
    selectionStart: 0,
    selectionEnd: 0,
    planMode: true,
    queuedCount: 0,
  };
  // IN-10: non-empty prompt at cursor 0 must NOT exit Plan Mode
  assert.deepEqual(
    composerKeymap.resolveComposerKeyAction({ key: "Backspace" }, baseCtx),
    { type: "noop" }
  );
  // Empty prompt at cursor 0 exits Plan Mode
  assert.deepEqual(
    composerKeymap.resolveComposerKeyAction({ key: "Backspace" }, { ...baseCtx, promptInput: "" }),
    { type: "exit_plan_mode" }
  );

  // IN-03: Ctrl+B / Ctrl+I / Ctrl+` / Ctrl+E
  const bold = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "b", ctrlKey: true },
    { promptInput: "hello world", selectionStart: 6, selectionEnd: 11 }
  );
  assert.equal(bold.handled, true);
  assert.equal(bold.command, "bold");
  assert.equal(bold.nextText, "hello **world**");

  const italic = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "i", ctrlKey: true },
    { promptInput: "abc", selectionStart: 0, selectionEnd: 3 }
  );
  assert.equal(italic.nextText, "*abc*");

  const codeE = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "e", ctrlKey: true },
    { promptInput: "fn", selectionStart: 0, selectionEnd: 2 }
  );
  assert.equal(codeE.command, "code");
  assert.equal(codeE.nextText, "`fn`");

  const codeTick = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "`", ctrlKey: true },
    { promptInput: "fn", selectionStart: 0, selectionEnd: 2 }
  );
  assert.equal(codeTick.nextText, "`fn`");

  // Shift+Enter list & quote continuation + empty-item exit
  const contUl = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Enter", shiftKey: true },
    { promptInput: "- 条目一", selectionStart: 5, selectionEnd: 5 }
  );
  assert.equal(contUl.nextText, "- 条目一\n- ");

  const contOl = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Enter", shiftKey: true },
    { promptInput: "1. 步骤一", selectionStart: 6, selectionEnd: 6 }
  );
  assert.equal(contOl.nextText, "1. 步骤一\n2. ");

  const contQuote = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Enter", shiftKey: true },
    { promptInput: "> 引用行", selectionStart: 5, selectionEnd: 5 }
  );
  assert.equal(contQuote.nextText, "> 引用行\n> ");

  const contTask = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Enter", shiftKey: true },
    { promptInput: "- [ ] 任务", selectionStart: 8, selectionEnd: 8 }
  );
  assert.equal(contTask.nextText, "- [ ] 任务\n- [ ] ");

  const exitQuote = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Enter", shiftKey: true },
    { promptInput: "> 第一行\n> ", selectionStart: 8, selectionEnd: 8 }
  );
  assert.equal(exitQuote.nextText, "> 第一行\n");

  // Tab / Shift+Tab 2-space indent/outdent
  const ind = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Tab" },
    { promptInput: "- item", selectionStart: 6, selectionEnd: 6 }
  );
  assert.equal(ind.nextText, "  - item");
  const out = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "Tab", shiftKey: true },
    { promptInput: "  - item", selectionStart: 8, selectionEnd: 8 }
  );
  assert.equal(out.nextText, "- item");

  // Strict IME guard blocks IN-03 shortcuts
  const imeBlocked = composerKeymap.resolveComposerInlineFormatShortcut(
    { key: "b", ctrlKey: true, nativeEvent: { isComposing: true, keyCode: 229 } },
    { promptInput: "abc", selectionStart: 0, selectionEnd: 3 }
  );
  assert.equal(imeBlocked.handled, false);
});

await test("P12-1B-03 ComposerAttachmentChip FolderIcon, ImageLightbox gallery & PastedTextChip 25000 inline restore gate", () => {
  const iconStub = new Proxy({}, { get: (_, k) => `icon:${String(k)}` });
  const host = compileInteractive("src/components/ComposerAttachmentChip.tsx", {
    "@tauri-apps/api/core": { invoke: async () => ({ isImage: false }) },
    "./Icons": iconStub,
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
  });

  // 1. FolderIcon for directory attachment
  const dirTree = host.render(host.exports.ComposerAttachmentChip, {
    file: { id: "dir-1", name: "docs", path: "D:/repo/docs", kind: "directory" },
    onRemove() {},
  });
  assert.ok(walk(dirTree).some((n) => n.type === "icon:FolderIcon"), "directory renders FolderIcon");

  // 2. Clickable image thumbnail opens ImageLightbox with gallery navigation
  const imgHost = host.createInstance();
  const imgProps = {
    file: {
      id: "img-1",
      name: "first.png",
      path: "D:/repo/first.png",
      kind: "image",
      imageDataUrl: "data:image/png;base64,AAAA",
    },
    galleryImages: [
      { id: "img-1", title: "first.png", src: "data:image/png;base64,AAAA" },
      { id: "img-2", title: "second.png", src: "data:image/png;base64,BBBB" },
    ],
    onRemove() {},
  };
  let imgTree = imgHost.render(host.exports.ComposerAttachmentChip, imgProps);
  const thumbBtn = walk(imgTree).find((n) => n.props?.className === "composer-attachment-thumb-btn");
  assert.ok(thumbBtn, "image attachment thumbnail is clickable");
  thumbBtn.props.onClick({ stopPropagation() {} });
  imgTree = imgHost.render(host.exports.ComposerAttachmentChip, imgProps);
  const lb = walk(imgTree).find((n) => n.type === "ImageLightbox");
  assert.ok(lb && lb.props.src === "data:image/png;base64,AAAA");
  assert.equal(typeof lb.props.onNext, "function");
  lb.props.onNext();
  imgTree = imgHost.render(host.exports.ComposerAttachmentChip, imgProps);
  assert.equal(walk(imgTree).find((n) => n.type === "ImageLightbox").props.src, "data:image/png;base64,BBBB");

  // 3. PastedTextChip: <= 25000 shows inline `在文本框中显示`; > 25000 hides it; click opens full-text modal
  const smallHost = host.createInstance();
  const smallChip = composerSerial.createPastedTextChip("第一行摘要\n" + "a".repeat(6000), { id: "p-small", createdAt: 1 });
  let restored = null;
  const smallProps = {
    chip: smallChip,
    onRemove() {},
    onRestoreToEditor: (t) => {
      restored = t;
    },
  };
  let smallTree = smallHost.render(host.exports.PastedTextChip, smallProps);
  assert.match(textOf(smallTree), /第一行摘要/);
  const inlineRestore = walk(smallTree).find((n) => n.props?.className === "composer-pasted-text-inline-restore-btn");
  assert.ok(inlineRestore, "charCount <= 25000 renders inline restore button");
  assert.equal(textOf(inlineRestore), "在文本框中显示");
  inlineRestore.props.onClick({ stopPropagation() {} });
  assert.equal(restored, smallChip.text);

  // Clicking trigger opens full-text dialog
  walk(smallTree).find((n) => n.props?.className === "composer-pasted-text-trigger").props.onClick();
  smallTree = smallHost.render(host.exports.PastedTextChip, smallProps);
  const preNode = walk(smallTree).find((n) => n.type === "pre");
  assert.equal(textOf(preNode), smallChip.text, "full-text modal shows full pasted content");

  // > 25000 chars hides inline & modal restore button
  const hugeHost = host.createInstance();
  const hugeChip = composerSerial.createPastedTextChip("超大粘贴\n" + "b".repeat(26000), { id: "p-huge", createdAt: 2 });
  const hugeProps = { chip: hugeChip, onRemove() {}, onRestoreToEditor() {} };
  let hugeTree = hugeHost.render(host.exports.PastedTextChip, hugeProps);
  assert.equal(
    walk(hugeTree).some((n) => n.props?.className === "composer-pasted-text-inline-restore-btn"),
    false,
    "charCount > 25000 hides inline restore button"
  );
  walk(hugeTree).find((n) => n.props?.className === "composer-pasted-text-trigger").props.onClick();
  hugeTree = hugeHost.render(host.exports.PastedTextChip, hugeProps);
  assert.equal(
    walk(hugeTree).some((n) => n.props?.className === "composer-pasted-text-restore-btn"),
    false,
    "charCount > 25000 hides modal restore button"
  );

  host.unmount();
  imgHost.unmount();
  smallHost.unmount();
  hugeHost.unmount();
});

// =========================================================================
// 8. Phase 2A: ComposerBox P12 Input Format Wiring (Rich Chips, IN-03, Quotes, Paste, Drag/Drop, Plan Tooltip)
// =========================================================================
function createComposerBoxTestHost(extraMocks = {}) {
  const iconStub = new Proxy({}, { get: (_, k) => `icon:${String(k)}` });
  return compileInteractive("src/components/ComposerBox.tsx", {
    "@tauri-apps/api/core": { invoke: async () => ({}) },
    "../bridge": { isTauriRuntime: () => false, tauriInvoke: async () => null },
    "../fsClient": {
      baseNameFsPath: (p) => String(p).replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || p,
      getMetadata: async (p) => ({ isDirectory: String(p).endsWith("/docs"), isFile: !String(p).endsWith("/docs") }),
    },
    "./Icons": iconStub,
    "./AppshotAttachment": { AppshotAttachment: "AppshotAttachment" },
    "./WorkModelPicker": { WorkModelPicker: "WorkModelPicker" },
    "./ModelSelector": { ModelSelector: "ModelSelector" },
    "./ImageLightbox": { ImageLightbox: "ImageLightbox" },
    ...extraMocks,
  });
}

function makeBaseComposerBoxProps(overrides = {}) {
  return {
    dictationSessionKey: "p12-s1",
    composerEnterBehavior: "enter",
    variant: "thread",
    hasActiveThread: true,
    promptInput: "",
    onPromptInputChange() {},
    onSendMessage() {},
    onQueueMessage() {},
    isStreaming: false,
    workspaces: [{ id: "w1", label: "repo", path: "D:/repo", active: true, hasAgentsMd: false }],
    activeWorkspace: { id: "w1", label: "repo", path: "D:/repo", active: true, hasAgentsMd: false },
    onSelectWorkspace() {},
    onPickNewFolder() {},
    gitStatus: { isGitRepo: true, root: "D:/repo", branch: "main", defaultBranch: "main", entries: [] },
    gitBranches: ["main"],
    onSwitchBranch() {},
    onCreateBranch() {},
    useWorktree: false,
    onSetUseWorktree() {},
    permissionMode: "ask",
    onSelectPermissionMode() {},
    models: [{ id: "gpt-5.4", model: "gpt-5.4", displayName: "GPT-5.4", isDefault: true }],
    selectedModelId: "gpt-5.4",
    defaultModelSelected: true,
    onSelectModel() {},
    reasoningEffort: "low",
    onSelectReasoningEffort() {},
    fastMode: false,
    onToggleFastMode() {},
    planMode: false,
    onTogglePlanMode() {},
    attachedFiles: [],
    onAttachFiles() {},
    onRemoveAttachedFile() {},
    workspaceFiles: ["src/App.tsx"],
    workspaceFileHits: [
      { name: "App.tsx", relPath: "src/App.tsx", relDir: "src", absPath: "D:/repo/src/App.tsx", isDirectory: false },
    ],
    skills: [
      {
        id: "verify",
        name: "verify",
        displayName: "Verify",
        description: "Run checks",
        path: "D:/home/.codex/skills/verify/SKILL.md",
        dirPath: "D:/home/.codex/skills/verify",
        installed: true,
        content: "",
        enabled: true,
      },
    ],
    ...overrides,
  };
}

await test("P12-2A-01 ComposerBox renders atomic Mention chips, #RRGGBB swatches, atomic Backspace, IN-03 shortcuts & plainTextMode", () => {
  const host = createComposerBoxTestHost();
  const props = makeBaseComposerBoxProps({
    promptInput: "检查 @src/App.tsx 与 $verify 主色 #181818 PR #123456",
    onPromptInputChange: (v) => {
      props.promptInput = v;
    },
  });
  let tree = host.render(host.exports.ComposerBox, props);
  assert.ok(walk(tree).some((n) => n.props?.["data-mention-token"] === "@src/App.tsx"), "renders @file atomic chip");
  assert.ok(walk(tree).some((n) => n.props?.["data-mention-token"] === "$verify"), "renders $skill atomic chip");
  assert.ok(walk(tree).some((n) => n.props?.["data-color-swatch"] === "#181818"), "renders live hex color swatch");
  assert.equal(walk(tree).some((n) => n.props?.["data-color-swatch"] === "#123456"), false, "skips PR #123456");

  // Single Backspace at end of @src/App.tsx atomically removes whole token
  const ta = walk(tree).find((n) => n.type === "textarea");
  const endOfMention = props.promptInput.indexOf("@src/App.tsx") + "@src/App.tsx".length;
  ta.props.onKeyDown({
    key: "Backspace",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    currentTarget: { selectionStart: endOfMention, selectionEnd: endOfMention },
    nativeEvent: { isComposing: false, keyCode: 8 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(props.promptInput, "检查  与 $verify 主色 #181818 PR #123456");

  // IN-03 Ctrl+B wraps selected text & Shift+Enter continues list
  props.promptInput = "hello world";
  tree = host.render(host.exports.ComposerBox, props);
  walk(tree).find((n) => n.type === "textarea").props.onKeyDown({
    key: "b",
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    currentTarget: { selectionStart: 6, selectionEnd: 11 },
    nativeEvent: { isComposing: false, keyCode: 66 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(props.promptInput, "hello **world**");

  // plainTextMode disables rich mirror & atomic chips cleanly
  props.promptInput = "检查 @src/App.tsx 主色 #181818";
  props.plainTextMode = true;
  tree = host.render(host.exports.ComposerBox, props);
  assert.equal(walk(tree).some((n) => n.props?.["data-mention-token"]), false);
  assert.equal(walk(tree).some((n) => n.props?.["data-color-swatch"]), false);
  host.unmount();
});

await test("P12-2A-02 ComposerBox wires ComposerContextQuoteChips, submit guard for pasted/quotes & Plan tooltip 关闭计划模式", () => {
  const host = createComposerBoxTestHost();
  let sends = 0;
  const props = makeBaseComposerBoxProps({
    promptInput: "",
    planMode: true,
    commentAttachments: [{ id: "c1", filePath: "src/App.tsx", startLine: 12, comment: "检查边界" }],
    onRemoveCommentAttachment() {},
    onClearCommentAttachments() {},
    selectedTextAttachments: [{ id: "s1", selectedText: "选中段落" }],
    onRemoveSelectedTextAttachment() {},
    onClearSelectedTextAttachments() {},
    onSendMessage: () => {
      sends += 1;
    },
  });
  const tree = host.render(host.exports.ComposerBox, props);
  // Plan Mode pill tooltip is exact Official zh-CN `关闭计划模式`
  const planBtn = walk(tree).find((n) => typeof n.props?.className === "string" && n.props.className.includes("composer-plan-indicator"));
  assert.ok(planBtn);
  assert.equal(planBtn.props.title, "关闭计划模式");
  assert.equal(planBtn.props["data-tooltip"], "关闭计划模式");

  // Context quote chips mounted in attachment strip & Send button enabled despite empty promptInput
  assert.ok(walk(tree).some((n) => n.props?.diffComments?.length === 1 && n.props?.selectedTexts?.length === 1));
  const sendBtn = walk(tree).find((n) => n.props?.className === "send-action-btn");
  assert.ok(sendBtn && sendBtn.props.disabled === false, "Quote attachments activate Send button");

  // Send button click fires onSendMessage
  sendBtn.props.onClick();
  assert.equal(sends, 1);
  host.unmount();
});

await test("P12-2A-03 ComposerBox URL/HTML/file paste, Shift+Drag overlay copy & workspace-path drop (attach vs Shift reference)", async () => {
  const host = createComposerBoxTestHost();
  const addedFiles = [];
  const addedMentions = [];
  const props = makeBaseComposerBoxProps({
    promptInput: "查看 官方文档 详情",
    onPromptInputChange: (v) => {
      props.promptInput = v;
    },
    onAddAttachedFiles: (files) => addedFiles.push(...files),
    onMentionSelected: (m) => addedMentions.push(m),
  });
  let tree = host.render(host.exports.ComposerBox, props);
  let ta = walk(tree).find((n) => n.type === "textarea");

  // 1. URL paste over selected text -> [官方文档](https://openai.com)
  ta.props.onPaste({
    currentTarget: { selectionStart: 3, selectionEnd: 7 },
    clipboardData: {
      items: [],
      files: [],
      getData: (t) => (t === "text/plain" ? "https://openai.com" : ""),
    },
    preventDefault() {},
  });
  assert.equal(props.promptInput, "查看 [官方文档](https://openai.com) 详情");

  // 2. HTML list paste -> Markdown list
  props.promptInput = "";
  tree = host.render(host.exports.ComposerBox, props);
  ta = walk(tree).find((n) => n.type === "textarea");
  ta.props.onPaste({
    currentTarget: { selectionStart: 0, selectionEnd: 0 },
    clipboardData: {
      items: [],
      files: [],
      getData: (t) => (t === "text/html" ? "<ul><li>第一项</li><li>第二项</li></ul>" : "第一项 第二项"),
    },
    preventDefault() {},
  });
  assert.equal(props.promptInput, "- 第一项\n- 第二项");

  // 3. DragOver without Shift -> `松开即可添加` + `长按 Shift 以拖放`; with Shift -> `松开即可添加引用`
  tree.props.onDragOver({ shiftKey: false, preventDefault() {}, stopPropagation() {} });
  tree = host.render(host.exports.ComposerBox, props);
  let overlay = walk(tree).find((n) => n.props?.className === "composer-drag-drop-overlay");
  assert.ok(overlay && textOf(overlay).includes("松开即可添加") && textOf(overlay).includes("长按 Shift 以拖放"));

  tree.props.onDragOver({ shiftKey: true, preventDefault() {}, stopPropagation() {} });
  tree = host.render(host.exports.ComposerBox, props);
  overlay = walk(tree).find((n) => n.props?.className === "composer-drag-drop-overlay");
  assert.ok(overlay && textOf(overlay).includes("松开即可添加引用"));

  // 4. Custom workspace-path drop WITHOUT Shift -> folder detected as kind="directory"
  tree.props.onDrop({
    shiftKey: false,
    dataTransfer: {
      files: [],
      getData: (t) => (t === "application/x-codex-workspace-path" ? "D:/repo/docs" : ""),
    },
    preventDefault() {},
    stopPropagation() {},
  });
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.equal(addedFiles.length, 1);
  assert.equal(addedFiles[0].kind, "directory");

  // 5. Custom workspace-path drop WITH Shift -> inserts inline `@src/App.tsx ` reference & registers mention!
  props.promptInput = "参考";
  tree = host.render(host.exports.ComposerBox, props);
  tree.props.onDrop({
    shiftKey: true,
    dataTransfer: {
      files: [],
      getData: (t) => (t === "application/x-codex-workspace-path" ? "D:/repo/src/App.tsx" : ""),
    },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(props.promptInput, "参考 @src/App.tsx ");
  assert.equal(addedMentions.at(-1)?.token, "@src/App.tsx");
  host.unmount();
});

// =========================================================================
// 9. Phase 2B: DiffDrawer File Viewer Line-Range Highlight, Draggable Tree & Diff Comment Chip Staging
// =========================================================================
function createDiffDrawerTestHost(extraMocks = {}) {
  const iconStub = new Proxy({}, { get: (_, k) => `icon:${String(k)}` });
  return compileInteractive("src/components/DiffDrawer.tsx", {
    "@tauri-apps/api/core": {
      invoke: async (cmd, args) => {
        if (cmd === "fs_list_dir") {
          return [
            { name: "docs", path: "D:/repo/docs", isDirectory: true, size: 0, mtimeMs: 1 },
            { name: "App.tsx", path: "D:/repo/src/App.tsx", isDirectory: false, size: 120, mtimeMs: 1 },
          ];
        }
        if (cmd === "fs_read_preview") {
          return {
            path: args.path,
            isBinary: false,
            isImage: false,
            content: "const a = 1;\nexport function demo() {\n  return a + 1;\n}\n",
            base64DataUrl: null,
            sizeBytes: 60,
            mtimeMs: 1,
          };
        }
        if (cmd === "git_diff") {
          return "diff --git a/src/App.tsx b/src/App.tsx\n--- a/src/App.tsx\n+++ b/src/App.tsx\n@@ -1,2 +1,2 @@\n-const oldVal = 1;\n+const newVal = 2;\n";
        }
        return null;
      },
    },
    "@tauri-apps/api/event": { listen: async () => () => {} },
    "../bridge": {
      isTauriRuntime: () => false,
      tauriInvoke: async () => null,
      tauriListen: async () => () => {},
      callAppServer: async () => ({}),
    },
    "../clipboard": { copyTextToClipboard: async () => true },
    "../gitMessageGeneration": { generateGitMessage: async () => "" },
    "../fileEditorSave": { saveFileEditorSnapshot: async () => ({}) },
    "../fsClient": {
      baseNameFsPath: (p) => String(p).replace(/\\/g, "/").split("/").pop() || "",
      createDirectory: async () => {},
      isBinaryBytes: () => false,
      joinFsPath: (...a) => a.join("/"),
      parentFsPath: (p) => String(p),
      readDirectory: async () => [
        { fileName: "docs", isDirectory: true, isFile: false },
        { fileName: "App.tsx", isDirectory: false, isFile: true },
      ],
      readFileBytes: async () =>
        new TextEncoder().encode("const a = 1;\nexport function demo() {\n  return a + 1;\n}\n"),
      removePath: async () => {},
      renamePath: async () => {},
      watchPath: async () => async () => {},
      writeFileText: async () => {},
    },
    "./Icons": iconStub,
    "./MarkdownView": { MarkdownView: "MarkdownView" },
    "./FileDiscardDialog": { FileDiscardDialog: "FileDiscardDialog" },
    "./NewTabPage": { NewTabPage: "NewTabPage" },
    "./BrowserToolbar": { BrowserToolbar: "BrowserToolbar" },
    "./SideChatPanel": { SideChatPanel: "SideChatPanel" },
    "./SideChatCloseConfirmModal": { SideChatCloseConfirmModal: "SideChatCloseConfirmModal" },
    "./SubagentAvatar": { SubagentAvatar: "SubagentAvatar" },
    "./SubagentsPanel": {
      BackgroundAgentTranscriptView: "BackgroundAgentTranscriptView",
      SubagentsPanel: "SubagentsPanel",
    },
    ...extraMocks,
  });
}

await test("P12-2B-01 DiffDrawer File Viewer renders line-numbered syntax-highlighted preview with [start, end] highlight & Edit toggle", async () => {
  const host = createDiffDrawerTestHost();
  const props = {
    open: true,
    cwd: "D:/repo",
    gitStatus: { isGitRepo: true, root: "D:/repo", branch: "main", entries: [] },
    onRefreshGit() {},
    onClose() {},
    initialTab: "files",
    selectedPreviewFile: "D:/repo/src/App.tsx",
    previewRequestId: 1,
    previewLineRange: { start: 2, end: 3 },
  };
  let tree = host.render(host.exports.DiffDrawer, props);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  tree = host.render(host.exports.DiffDrawer, props);

  const previewRegion = walk(tree).find((n) => n.props?.["data-testid"] === "file-viewer-code-preview");
  assert.ok(previewRegion, "File Viewer defaults to line-numbered syntax-highlighted preview mode");
  const lines = walk(previewRegion).filter((n) => typeof n.props?.["data-line-number"] === "number");
  assert.ok(lines.length >= 4);
  assert.equal(lines[0].props["data-highlighted"], undefined, "line 1 is not highlighted");
  assert.equal(lines[1].props["data-highlighted"], "true", "line 2 is highlighted");
  assert.equal(lines[2].props["data-highlighted"], "true", "line 3 is highlighted");
  assert.equal(lines[3].props["data-highlighted"], undefined, "line 4 is not highlighted");
  assert.ok(
    walk(previewRegion).some((n) => n.props?.className === "hljs-keyword"),
    "syntax highlighting renders Official .hljs-* token classes"
  );

  // Clicking 编辑 switches to <textarea className="file-editor-textarea">
  const modeToggle = walk(tree).find((n) => n.props?.["data-testid"] === "file-viewer-mode-toggle");
  assert.ok(modeToggle && textOf(modeToggle) === "编辑");
  modeToggle.props.onClick();
  tree = host.render(host.exports.DiffDrawer, props);
  assert.ok(walk(tree).some((n) => n.props?.className === "file-editor-textarea"), "Edit mode mounts file-editor-textarea");
  assert.equal(textOf(walk(tree).find((n) => n.props?.["data-testid"] === "file-viewer-mode-toggle")), "预览");
  host.unmount();
});

await test("P12-2B-02 DiffDrawer workspace file tree rows are draggable with application/x-codex-workspace-path", async () => {
  const host = createDiffDrawerTestHost();
  const props = {
    open: true,
    cwd: "D:/repo",
    gitStatus: { isGitRepo: true, root: "D:/repo", branch: "main", entries: [] },
    onRefreshGit() {},
    onClose() {},
    initialTab: "files",
  };
  let tree = host.render(host.exports.DiffDrawer, props);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  tree = host.render(host.exports.DiffDrawer, props);

  const entryWrappers = walk(tree).filter((n) => typeof n.type === "function" && typeof n.props?.renderRow === "function");
  assert.ok(entryWrappers.length >= 2, "renders workspace directory & file entries");
  const rowNode = entryWrappers[0].props.renderRow(entryWrappers[0].props.item, 0, false, () => {}, "g1");
  assert.equal(rowNode.props.draggable, true, "tree row is draggable");
  const dragged = new Map();
  rowNode.props.onDragStart({
    dataTransfer: {
      setData: (k, v) => dragged.set(k, v),
      effectAllowed: "",
    },
  });
  assert.equal(dragged.get("application/x-codex-workspace-path"), entryWrappers[0].props.item.path);
  assert.equal(dragged.get("text/plain"), entryWrappers[0].props.item.path);
  host.unmount();
});

await test("P12-2B-03 DiffDrawer Diff inline comment stages Composer # 个评论 chip via onAddCommentAttachment + keeps 立即发送 & legacy fallback", async () => {
  const host = createDiffDrawerTestHost();
  const staged = [];
  const sentNow = [];
  const emptyTurns = [];
  const props = {
    open: true,
    cwd: "D:/repo",
    turns: emptyTurns,
    branches: [],
    modelReviewComments: [],
    gitStatus: {
      isGitRepo: true,
      root: "D:/repo",
      branch: "main",
      entries: [{ path: "src/App.tsx", status: "M", unstaged: true, staged: false }],
    },
    onRefreshGit() {},
    onClose() {},
    initialTab: "changes",
    onAddCommentAttachment: (c) => staged.push(c),
    onSendReviewComment: (p) => sentNow.push(p),
  };
  let tree = host.render(host.exports.DiffDrawer, props);
  for (let i = 0; i < 8; i++) await Promise.resolve();
  tree = host.render(host.exports.DiffDrawer, props);

  // Click an added diff line to open inline comment box
  const diffLine = walk(tree).find(
    (n) => typeof n.props?.className === "string" && n.props.className.includes("diff-line-add")
  );
  assert.ok(diffLine, "renders clickable added diff line");
  diffLine.props.onClick();
  tree = host.render(host.exports.DiffDrawer, props);

  const commentInput = walk(tree).find((n) => n.props?.placeholder === "针对此行向 Codex 提出修改意见...");
  assert.ok(commentInput, "opens inline diff comment box");
  commentInput.props.onChange({ target: { value: "改为 const" } });
  tree = host.render(host.exports.DiffDrawer, props);

  const addChipBtn = walk(tree).find((n) => n.type === "button" && textOf(n) === "添加到对话");
  const sendNowBtn = walk(tree).find((n) => n.type === "button" && textOf(n) === "立即发送");
  assert.ok(addChipBtn && sendNowBtn, "shows both 添加到对话 primary & 立即发送 secondary when onAddCommentAttachment is provided");

  addChipBtn.props.onClick();
  assert.equal(staged.length, 1);
  assert.equal(sentNow.length, 0, "staging chip must NOT send immediately");
  assert.equal(staged[0].filePath, "src/App.tsx");
  assert.equal(staged[0].comment, "改为 const");
  assert.match(staged[0].codeExcerpt, /\+const newVal = 2;/);

  // Re-open & click 立即发送
  tree = host.render(host.exports.DiffDrawer, props);
  walk(tree).find((n) => typeof n.props?.className === "string" && n.props.className.includes("diff-line-add")).props.onClick();
  tree = host.render(host.exports.DiffDrawer, props);
  walk(tree).find((n) => n.props?.placeholder === "针对此行向 Codex 提出修改意见...").props.onChange({ target: { value: "立刻改" } });
  tree = host.render(host.exports.DiffDrawer, props);
  walk(tree).find((n) => n.type === "button" && textOf(n) === "立即发送").props.onClick();
  assert.equal(sentNow.length, 1);
  assert.match(sentNow[0], /立刻改/);

  // Backward compatibility: omitting onAddCommentAttachment keeps 发送给 Codex
  const legacyProps = { ...props, onAddCommentAttachment: undefined };
  tree = host.render(host.exports.DiffDrawer, legacyProps);
  walk(tree).find((n) => typeof n.props?.className === "string" && n.props.className.includes("diff-line-add")).props.onClick();
  tree = host.render(host.exports.DiffDrawer, legacyProps);
  const legacyBtn = walk(tree).find((n) => n.type === "button" && textOf(n) === "发送给 Codex");
  assert.ok(legacyBtn, "keeps legacy 发送给 Codex button when onAddCommentAttachment is omitted");
  host.unmount();
});

// =========================================================================
// 10. Phase 2 Step 4: App.tsx & QuickSearchModal End-to-End P12 Wiring
// =========================================================================
const appSourceText = fs.readFileSync(path.resolve("src/App.tsx"), "utf8");
const appSourceAst = ts.createSourceFile("src/App.tsx", appSourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function findAppDecls() {
  const decls = new Map();
  const jsxByTag = new Map();
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      decls.set(node.name.text, node.initializer);
    }
    if (ts.isFunctionDeclaration(node) && node.name) {
      decls.set(node.name.text, node);
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(appSourceAst);
      const list = jsxByTag.get(tag) ?? [];
      list.push(node);
      jsxByTag.set(tag, list);
    }
    ts.forEachChild(node, visit);
  }
  visit(appSourceAst);
  return { decls, jsxByTag };
}
const appIndex = findAppDecls();
const jsxAttrExpr = (el, name) =>
  el.attributes.properties
    .find((p) => ts.isJsxAttribute(p) && p.name.getText(appSourceAst) === name)
    ?.initializer?.expression?.getText(appSourceAst);

await test("P12-2S4-01 App.tsx openPreviewFile preserves [start, end] previewLineRange & wires DiffDrawer", () => {
  const openDecl = appIndex.decls.get("openPreviewFile");
  assert.ok(openDecl && ts.isCallExpression(openDecl), "openPreviewFile useCallback exists");
  const cbSource = openDecl.arguments[0].getText(appSourceAst);
  const transpiled = ts.transpileModule(`(${cbSource})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;

  const state = { finding: "x", file: null, line: undefined, range: null, reqId: 0, drawer: false };
  const openFn = vm.runInNewContext(transpiled, {
    activeThreadCwdRef: { current: "D:/repo" },
    activeWorkspacePathRef: { current: "D:/repo" },
    joinFsPath: (...parts) => parts.join("/"),
    setSelectedReviewFinding: (v) => { state.finding = v; },
    setSelectedPreviewFile: (v) => { state.file = v; },
    setPreviewLine: (v) => { state.line = v; },
    setPreviewLineRange: (v) => { state.range = v; },
    setPreviewRequestId: (fn) => { state.reqId = fn(state.reqId); },
    setShowRightDrawer: (v) => { state.drawer = v; },
  });

  openFn("src/App.tsx", 12, 24);
  assert.equal(state.file, "D:/repo/src/App.tsx");
  assert.equal(state.line, 12);
  assert.deepEqual({ ...state.range }, { start: 12, end: 24 });
  assert.equal(state.reqId, 1);
  assert.equal(state.drawer, true);

  openFn("D:/repo/README.md", 5);
  assert.deepEqual({ ...state.range }, { start: 5, end: 5 });

  openFn("D:/repo/README.md");
  assert.equal(state.line, undefined);
  assert.equal(state.range, null);

  const diffDrawers = appIndex.jsxByTag.get("DiffDrawer") ?? [];
  assert.ok(diffDrawers.length >= 1);
  const dd = diffDrawers[0];
  assert.equal(jsxAttrExpr(dd, "previewLine"), "previewLine");
  assert.equal(jsxAttrExpr(dd, "previewLineRange"), "previewLineRange");
  assert.equal(jsxAttrExpr(dd, "onAddCommentAttachment"), "handleAddCommentAttachment");
  assert.equal(jsxAttrExpr(dd, "onOpenSideChatFile"), "openPreviewFile");
});

await test("P12-2S4-02 App.tsx forwards openPreviewFile (line & endLine) & MarkdownView context callbacks everywhere", () => {
  const mdNodes = appIndex.jsxByTag.get("MarkdownView") ?? [];
  assert.ok(mdNodes.length >= 2, "both assistant message & reasoning MarkdownView instances wired");
  for (const md of mdNodes) {
    assert.equal(jsxAttrExpr(md, "onOpenFile"), "openPreviewFile");
    assert.equal(jsxAttrExpr(md, "onOpenFileExternal"), "handleOpenExternalFile");
    assert.equal(jsxAttrExpr(md, "onRevealInExplorer"), "handleRevealFileInExplorer");
    assert.equal(jsxAttrExpr(md, "onReadFileContents"), "handleReadFileContents");
    assert.equal(jsxAttrExpr(md, "onOpenExternalUrl"), "handleOpenExternalUrl");
  }
  for (const tag of ["ProposedPlanCard", "FileChangeCard", "CommandExecutionCard", "UserMessageBubble"]) {
    const nodes = appIndex.jsxByTag.get(tag) ?? [];
    assert.ok(nodes.length >= 1, `${tag} rendered in App.tsx`);
    assert.equal(jsxAttrExpr(nodes[0], "onOpenFile"), "openPreviewFile", `${tag} forwards full openPreviewFile without dropping line/endLine`);
  }
});

await test("P12-2S4-03 App.tsx wires commentAttachments & plainTextMode with single-identifier renderThreadComposer & send/queue serialization", () => {
  const renderComposerSrc = appIndex.decls.get("renderThreadComposer")?.getText(appSourceAst) ?? "";
  for (const prop of [
    "plainTextMode={composerPlainTextMode}",
    "commentAttachments={composerCommentAttachments}",
    "onRemoveCommentAttachment={handleRemoveCommentAttachment}",
    "onClearCommentAttachments={handleClearCommentAttachments}",
    "onJumpToCommentFile={openPreviewFile}",
    "selectedTextAttachments={composerSelectedTextItems}",
    "onUpdateSelectedTextAttachmentComment={handleUpdateMainSelectedTextComment}",
  ]) {
    assert.ok(renderComposerSrc.includes(prop), `renderThreadComposer includes single-identifier ${prop}`);
  }
  const sendSrc = appIndex.decls.get("handleSendMessage")?.getText(appSourceAst) ?? "";
  assert.ok(sendSrc.includes("activeCommentAttachments.length === 0"), "handleSendMessage empty guard allows staged Diff comments");
  assert.ok(sendSrc.includes("diffCommentAttachments: activeCommentAttachments"), "handleSendMessage passes diffCommentAttachments to buildComposerTurnInput");
  assert.ok(sendSrc.includes("handleClearCommentAttachments()"), "handleSendMessage clears staged Diff comments after dispatch");

  const enqueueSrc = appIndex.decls.get("handleEnqueueFollowup")?.getText(appSourceAst) ?? "";
  assert.ok(enqueueSrc.includes("commentAttachments.length === 0"), "handleEnqueueFollowup allows staged Diff comments");
  assert.ok(enqueueSrc.includes("diffCommentAttachments: commentAttachments"), "handleEnqueueFollowup passes diffCommentAttachments to buildComposerTurnInput");
  assert.ok(enqueueSrc.includes("handleClearCommentAttachments()"), "handleEnqueueFollowup clears staged Diff comments after enqueue");
});

await test("P12-2S4-04 extractLastCodeBlockFromTurns & QuickSearchModal 复制最后一个代码块 command", () => {
  const helperFn = appIndex.decls.get("findLastCodeBlockInNodes")?.getText(appSourceAst);
  const extractFn = appIndex.decls.get("extractLastCodeBlockFromTurns")?.getText(appSourceAst);
  assert.ok(helperFn && extractFn, "extractLastCodeBlockFromTurns helpers exist in App.tsx");
  const { extractTextFromItem } = require(fileURLToPath(new URL("../src/threadText.ts", import.meta.url)));
  const extractLastCodeBlockFromTurns = vm.runInNewContext(
    ts.transpileModule(`${helperFn}\n${extractFn.replace(/^export\s+/, "")}\nextractLastCodeBlockFromTurns;`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { parseMarkdownDocument, extractTextFromItem }
  );

  assert.equal(extractLastCodeBlockFromTurns([]), null, "returns null when no turns exist");
  const turnsFixture = [
    {
      id: "t1",
      items: [
        { type: "userMessage", text: "```js\nconst fromUser = 1;\n```" },
        { type: "agentMessage", text: "第一段：\n```ts\nconst first = 1;\n```" },
      ],
    },
    {
      id: "t2",
      items: [
        {
          type: "agentMessage",
          text: "<details><summary>展开</summary>\n\n```rust\nfn latest_nested() -> i32 { 42 }\n```\n\n</details>",
        },
        { type: "userMessage", text: "```py\nignored_user_code = True\n```" },
      ],
    },
  ];
  assert.equal(
    extractLastCodeBlockFromTurns(turnsFixture),
    "fn latest_nested() -> i32 { 42 }",
    "extracts last assistant fenced code block (including nested inside <details>) and ignores user messages"
  );

  // Verify QuickSearchModal surfaces & executes 复制最后一个代码块
  // (CW-08 collapses empty root/all to Official 2 items: 新聊天 / 打开文件夹; querying surfaces 复制最后一个代码块)
  const qsHost = compileInteractive("src/components/QuickSearchModal.tsx", {
    "@tauri-apps/api/path": { homeDir: async () => "C:/Users/test", normalize: async (p) => p },
    "../bridge": { callAppServer: async () => ({}), isTauriRuntime: () => false, tauriInvoke: async () => null },
    "../fsClient": { baseNameFsPath: (p) => String(p).split(/[\\/]/).pop() || "", getMetadata: async () => null, joinFsPath: (...a) => a.join("/") },
    "../fuzzyFileSearch": { createFuzzyFileSearch: () => ({ search: () => {}, dispose: () => {} }) },
    "../slashCommands": { getVisibleSlashCommands: () => [] },
    "./SearchFolderDialog": { SearchFolderDialog: "SearchFolderDialog" },
  });
  let copiedLast = 0;
  let closed = 0;
  const qsTree = qsHost.render(qsHost.exports.QuickSearchModal, {
    open: true,
    mode: "root",
    initialQuery: { value: "复制" },
    threads: [],
    chatHistoryReady: true,
    pinnedThreadIds: [],
    skills: [],
    getChatProjectLabel: () => undefined,
    onClose: () => { closed += 1; },
    onSelectThread: () => {},
    onSelectFile: () => {},
    onSearchFiles: () => {},
    onSearchChats: () => {},
    onSelectSkill: () => {},
    onNavigateSettings: () => {},
    onNavigateRoute: () => {},
    onStartNewChat: () => {},
    onTriggerCommand: () => {},
    onCopyLastCodeBlock: () => { copiedLast += 1; },
    onSelectSlashCommand: () => {},
  });
  const copyRow = walk(qsTree).find(
    (n) => typeof n.props?.className === "string" && n.props.className.includes("quick-search-row") && textOf(n).includes("复制最后一个代码块")
  );
  assert.ok(copyRow, "QuickSearchModal renders 复制最后一个代码块 action");
  copyRow.props.onClick();
  assert.equal(copiedLast, 1, "clicking 复制最后一个代码块 invokes onCopyLastCodeBlock");
  assert.equal(closed, 1, "closes QuickSearchModal after invoking 复制最后一个代码块");
  qsHost.unmount();

  const qsNodes = appIndex.jsxByTag.get("QuickSearchModal") ?? [];
  assert.ok(qsNodes.length >= 1 && jsxAttrExpr(qsNodes[0], "onCopyLastCodeBlock")?.includes("handleCopyLastCodeBlock"));
});

console.log(`\nALL P12 FORMAT INTERACTIONS CHECKS PASSED (${passed} cases)!`);
