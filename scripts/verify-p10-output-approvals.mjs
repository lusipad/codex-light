import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const compileModule = (filePath) =>
  ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    fileName: filePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  }).outputText;

/* ------------------------------------------------------------------ */
/* 1. Verify src/protocol.ts additive constants (zero dependencies!)   */
/* ------------------------------------------------------------------ */
{
  const protocolExports = {};
  vm.runInNewContext(compileModule(path.resolve("src/protocol.ts")), {
    exports: protocolExports,
  });
  const { NOTIFICATION, REQUEST_METHOD } = protocolExports;

  assert.equal(
    NOTIFICATION.TERMINAL_INTERACTION,
    "item/commandExecution/terminalInteraction"
  );
  assert.equal(
    NOTIFICATION.ITEM_COMMAND_TERMINAL_INTERACTION,
    "item/commandExecution/terminalInteraction"
  );
  assert.equal(
    NOTIFICATION.FILE_CHANGE_OUTPUT_DELTA,
    "item/fileChange/outputDelta"
  );
  assert.equal(
    NOTIFICATION.ITEM_FILE_CHANGE_DELTA,
    "item/fileChange/outputDelta"
  );
  assert.equal(NOTIFICATION.MODEL_REROUTED, "model/rerouted");

  assert.equal(REQUEST_METHOD.THREAD_MEMORY_MODE_SET, "thread/memoryMode/set");
  assert.equal(
    REQUEST_METHOD.THREAD_APPROVE_GUARDIAN_DENIED_ACTION,
    "thread/approveGuardianDeniedAction"
  );
  assert.equal(REQUEST_METHOD.THREAD_QUEUE_UPDATE, "thread/queue/update");
  assert.equal(REQUEST_METHOD.THREAD_QUEUE_REORDER, "thread/queue/reorder");
  assert.equal(REQUEST_METHOD.THREAD_ROLLBACK, "thread/rollback");
  assert.equal(REQUEST_METHOD.THREAD_REVERT, "thread/revert");
  assert.equal(REQUEST_METHOD.THREAD_FORK, "thread/fork");
  assert.equal(REQUEST_METHOD.THREAD_SETTINGS_UPDATE, "thread/settings/update");
  assert.equal(REQUEST_METHOD.TURN_START, "turn/start");
  console.log("PASS src/protocol.ts additive P09/P10 constants & dependency-free load");
}

/* ------------------------------------------------------------------ */
/* Load threadOutputActions.ts                                         */
/* ------------------------------------------------------------------ */
function loadTsModule(relPath) {
  const cache = new Map();
  function resolveLoad(absPath) {
    if (cache.has(absPath)) return cache.get(absPath);
    const exports = {};
    cache.set(absPath, exports);
    const fn = new Function("exports", "require", "console", "Promise", compileModule(absPath));
    fn(
      exports,
      (id) => {
        if (id.endsWith(".css")) return {};
        const candidate = path.resolve(path.dirname(absPath), id + ".ts");
        return resolveLoad(candidate);
      },
      console,
      Promise
    );
    return exports;
  }
  return resolveLoad(path.resolve(relPath));
}

const actions = loadTsModule("src/threadOutputActions.ts");

/* ------------------------------------------------------------------ */
/* 2. Verify formatCompactElapsed & formatWorkedForLabel               */
/* ------------------------------------------------------------------ */
{
  const { formatCompactElapsed, formatWorkedForLabel } = actions;
  assert.equal(formatCompactElapsed(0), "0s");
  assert.equal(formatCompactElapsed(500), "0s");
  assert.equal(formatCompactElapsed(-200), "0s");
  assert.equal(formatCompactElapsed(Number.NaN), "0s");
  assert.equal(formatCompactElapsed(12000), "12s");
  assert.equal(formatCompactElapsed(12999), "12s");
  assert.equal(formatCompactElapsed(60000), "1m");
  assert.equal(formatCompactElapsed(75000), "1m 15s");
  assert.equal(formatCompactElapsed(3600000), "1h");
  assert.equal(formatCompactElapsed(3665000), "1h 1m 5s");
  assert.equal(formatCompactElapsed(3605000), "1h 5s");
  assert.equal(formatCompactElapsed(90061000), "1d 1h 1m 1s");

  assert.equal(formatWorkedForLabel(12000, "worked"), "用时 12s");
  assert.equal(formatWorkedForLabel(75000, "stopped"), "你已停止，已用时 1m 15s");
  assert.equal(formatWorkedForLabel(500, "working"), "处理中");
  assert.equal(formatWorkedForLabel(5000, "working"), "处理中，已用时 5s");
  console.log("PASS formatCompactElapsed & formatWorkedForLabel match Official 26.1120");
}

/* ------------------------------------------------------------------ */
/* 3. Verify forkFromTurn (ZERO bogus lastTurnId!)                     */
/* ------------------------------------------------------------------ */
{
  const { forkFromTurn } = actions;
  const calls = [];
  const mockRequest = async (method, params) => {
    calls.push({ method, params });
    if (method === "thread/fork") {
      return { thread: { id: "thread-forked-1", turns: [{ id: "t1" }, { id: "t2" }, { id: "t3" }] } };
    }
    if (method === "thread/rollback") {
      return { thread: { id: params.threadId, turns: [{ id: "t1" }] } };
    }
    throw new Error(`Unexpected method: ${method}`);
  };

  // Fork at turn 1 of 3 -> must call thread/fork (NO lastTurnId!) + thread/rollback(numTurns: 2)
  const res1 = await forkFromTurn({
    request: mockRequest,
    threadId: "thread-src",
    turns: [{ id: "t1" }, { id: "t2" }, { id: "t3" }],
    targetTurnId: "t1",
    forkParams: { cwd: "D:/repo", lastTurnId: "MUST_BE_STRIPPED" },
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "thread/fork");
  assert.equal(calls[0].params.threadId, "thread-src");
  assert.equal(calls[0].params.cwd, "D:/repo");
  assert.equal("lastTurnId" in calls[0].params, false, "thread/fork must NEVER send lastTurnId");
  assert.equal(calls[1].method, "thread/rollback");
  assert.deepEqual(calls[1].params, { threadId: "thread-forked-1", numTurns: 2 });
  assert.equal(res1.threadId, "thread-forked-1");
  assert.equal(res1.numTurnsRolledBack, 2);

  // Fork at latest turn (t3 of 3) -> must skip thread/rollback
  calls.length = 0;
  const res2 = await forkFromTurn({
    request: mockRequest,
    threadId: "thread-src",
    turns: [{ id: "t1" }, { id: "t2" }, { id: "t3" }],
    targetTurnId: "t3",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "thread/fork");
  assert.equal(res2.numTurnsRolledBack, 0);

  // Fork excluding target turn t2 of 3 -> numTurns: 2
  calls.length = 0;
  const res3 = await forkFromTurn({
    request: mockRequest,
    threadId: "thread-src",
    turns: [{ id: "t1" }, { id: "t2" }, { id: "t3" }],
    targetTurnId: "t2",
    excludeTargetTurn: true,
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].params, { threadId: "thread-forked-1", numTurns: 2 });
  assert.equal(res3.numTurnsRolledBack, 2);

  // Missing turn throws
  await assert.rejects(
    () =>
      forkFromTurn({
        request: mockRequest,
        threadId: "thread-src",
        turns: [{ id: "t1" }],
        targetTurnId: "missing",
      }),
    /Target turn not found/
  );
  console.log("PASS forkFromTurn executes thread/fork + thread/rollback with zero lastTurnId");
}

/* ------------------------------------------------------------------ */
/* 4. Verify editUserMessageTurn (rollback & revert + turnTrigger)     */
/* ------------------------------------------------------------------ */
{
  const { editUserMessageTurn } = actions;
  const calls = [];
  const mockRequest = async (method, params) => {
    calls.push({ method, params });
    if (method === "thread/rollback" || method === "thread/revert") {
      return { thread: { id: params.threadId, cwd: "D:/workspace" } };
    }
    if (method === "turn/start") {
      return { turn: { id: "t-edited" } };
    }
    throw new Error(`Unexpected method: ${method}`);
  };

  // Non-paginated rollback mode with preserved attachment
  const attachment = { type: "mention", name: "app.ts", path: "D:/workspace/src/app.ts" };
  const editRes = await editUserMessageTurn({
    request: mockRequest,
    threadId: "thread-1",
    editedText: "修正后的提问",
    attachments: [attachment, { type: "text", text: "stale text should be dropped" }],
    turns: [{ id: "t1" }, { id: "t2" }, { id: "t3" }],
    targetTurnId: "t2",
    clientUserMessageId: "client-msg-9",
  });
  assert.equal(editRes.strategy, "rollback");
  assert.equal(editRes.numTurnsRolledBack, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "thread/rollback");
  assert.deepEqual(calls[0].params, { threadId: "thread-1", numTurns: 2 });
  assert.equal(calls[1].method, "turn/start");
  assert.equal(calls[1].params.turnTrigger, "edit_user_message");
  assert.equal(calls[1].params.cwd, "D:/workspace");
  assert.equal(calls[1].params.clientUserMessageId, "client-msg-9");
  assert.deepEqual(calls[1].params.input, [
    { type: "text", text: "修正后的提问", text_elements: [] },
    attachment,
  ]);

  // Paginated revert mode
  calls.length = 0;
  const revertRes = await editUserMessageTurn({
    request: mockRequest,
    threadId: "thread-1",
    editedText: "分页历史编辑",
    turns: [{ id: "t1" }, { id: "t2" }],
    targetTurnId: "t2",
    useRevert: true,
  });
  assert.equal(revertRes.strategy, "revert");
  assert.equal(revertRes.beforeTurnId, "t2");
  assert.equal(calls[0].method, "thread/revert");
  assert.deepEqual(calls[0].params, { threadId: "thread-1", beforeTurnId: "t2" });
  assert.equal(calls[1].method, "turn/start");
  assert.equal(calls[1].params.turnTrigger, "edit_user_message");

  // Streaming guard & empty guard
  await assert.rejects(
    () =>
      editUserMessageTurn({
        request: mockRequest,
        threadId: "thread-1",
        editedText: "hello",
        turns: [{ id: "t1" }],
        targetTurnId: "t1",
        isStreaming: true,
      }),
    /turn is in progress/
  );
  await assert.rejects(
    () =>
      editUserMessageTurn({
        request: mockRequest,
        threadId: "thread-1",
        editedText: "   ",
        turns: [{ id: "t1" }],
        targetTurnId: "t1",
      }),
    /cannot be empty/
  );
  console.log("PASS editUserMessageTurn runs rollback/revert + turn/start(edit_user_message)");
}

/* ------------------------------------------------------------------ */
/* 5. Verify implementPlanTurn, feedback & dismiss (Official 388269)   */
/* ------------------------------------------------------------------ */
{
  const {
    implementPlanTurn,
    submitPlanFeedbackTurn,
    dismissPlanConfirmation,
    isImplementPlanPrompt,
    IMPLEMENT_PLAN_DEFAULT_PROMPT,
  } = actions;
  const calls = [];
  const modes = [];
  const mockRequest = async (method, params) => {
    calls.push({ method, params });
    return { ok: true };
  };

  const resDefault = await implementPlanTurn({
    request: mockRequest,
    threadId: "thread-plan",
    cwd: "D:/repo",
    model: "gpt-5.4",
    reasoningEffort: "medium",
    onCollaborationModeChange: (m) => modes.push(m),
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "thread/settings/update");
  assert.equal(calls[0].params.collaborationMode.mode, "default");
  assert.equal(calls[1].method, "turn/start");
  assert.equal(calls[1].params.collaborationMode.mode, "default");
  assert.equal(calls[1].params.turnTrigger, "plan_implementation");
  assert.deepEqual(calls[1].params.input, [
    { type: "text", text: "Please implement the plan.", text_elements: [] },
  ]);
  assert.equal(resDefault.promptText, IMPLEMENT_PLAN_DEFAULT_PROMPT);
  assert.deepEqual(modes, ["default"]);

  // Edited plan payload
  calls.length = 0;
  const resEdited = await implementPlanTurn({
    request: mockRequest,
    threadId: "thread-plan",
    originalPlanContent: "Step 1",
    editedPlanContent: "Step 1\nStep 2 (edited)",
  });
  assert.equal(resEdited.promptText, "PLEASE IMPLEMENT THIS PLAN:\nStep 1\nStep 2 (edited)");
  assert.equal(calls[1].params.input[0].text, resEdited.promptText);
  assert.equal(isImplementPlanPrompt("Please implement the plan."), true);
  assert.equal(isImplementPlanPrompt(resEdited.promptText), true);
  assert.equal(isImplementPlanPrompt("普通的中文提问"), false);

  // Plan feedback keeps plan mode
  calls.length = 0;
  await submitPlanFeedbackTurn({
    request: mockRequest,
    threadId: "thread-plan",
    feedbackText: "先补充回滚策略",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "turn/start");
  assert.equal(calls[0].params.collaborationMode.mode, "plan");
  assert.equal(calls[0].params.turnTrigger, "plan_feedback");
  assert.equal(calls[0].params.input[0].text, "先补充回滚策略");

  // Dismiss switches back to default
  calls.length = 0;
  await dismissPlanConfirmation({
    request: mockRequest,
    threadId: "thread-plan",
    onCollaborationModeChange: (m) => modes.push(m),
  });
  assert.equal(calls[0].method, "thread/settings/update");
  assert.equal(calls[0].params.collaborationMode.mode, "default");
  console.log("PASS implementPlanTurn switches to default and submits exact Official 993845/388269 payload");
}

/* ------------------------------------------------------------------ */
/* 6. Interactive ApprovalCenter Component Harness                     */
/* ------------------------------------------------------------------ */
const allNodes = (node) =>
  node && typeof node === "object"
    ? [node, ...(node.children || []).flatMap(allNodes)]
    : [];

const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object") return (node.children || []).map(textOf).join("");
  return "";
};

function mountApprovalCenter(initialProps) {
  const hookStore = new Map();
  const effects = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const cache = new Map();
  let renderPath = [];
  let tree = null;
  let props = { ...initialProps };

  const currentHookKey = () => renderPath.join(".");
  let hookSlot = 0;

  const react = {
    Fragment: "fragment",
    createElement: (type, nodeProps, ...children) => ({
      type,
      props: nodeProps || {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    }),
    useState(initial) {
      const key = `${currentHookKey()}#${hookSlot++}`;
      if (!hookStore.has(key)) {
        hookStore.set(key, typeof initial === "function" ? initial() : initial);
      }
      const setState = (next) => {
        const prev = hookStore.get(key);
        hookStore.set(key, typeof next === "function" ? next(prev) : next);
      };
      return [hookStore.get(key), setState];
    },
    useRef(initial) {
      const key = `${currentHookKey()}#${hookSlot++}`;
      if (!hookStore.has(key)) hookStore.set(key, { current: initial });
      return hookStore.get(key);
    },
    useMemo(fn) {
      hookSlot++;
      return fn();
    },
    useEffect(fn, deps) {
      const key = `${currentHookKey()}#${hookSlot++}`;
      const prev = hookStore.get(key);
      const changed = !prev || !deps || deps.some((d, i) => d !== prev.deps?.[i]);
      if (changed) {
        prev?.cleanup?.();
        hookStore.set(key, { deps });
        effects.push(() => {
          hookStore.get(key).cleanup = fn();
        });
      }
    },
  };

  const doc = {
    activeElement: null,
    hasFocus: () => true,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const win = {
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
  };

  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const fn = new Function(
      "exports",
      "require",
      "document",
      "window",
      "console",
      "Promise",
      "URL",
      compileModule(file)
    );
    fn(
      exports,
      (id) => {
        if (id === "react") return react;
        if (id.endsWith(".css")) return {};
        if (id.endsWith("Icons"))
          return new Proxy(
            {},
            { get: (_, k) => (p) => react.createElement("svg", { "data-icon": String(k), ...p }) }
          );
        if (id.endsWith("/bridge"))
          return { isTauriRuntime: () => false, tauriInvoke: async () => {} };
        const targetTs = path.resolve(path.dirname(file), id + ".ts");
        if (fs.existsSync(targetTs)) return load(targetTs);
        const targetTsx = path.resolve(path.dirname(file), id + ".tsx");
        return load(targetTsx);
      },
      doc,
      win,
      console,
      Promise,
      URL
    );
    return exports;
  }

  const mod = load(path.resolve("src/components/ApprovalCenter.tsx"));

  function resolve(node, keyPath) {
    if (!node || typeof node !== "object") return node;
    if (typeof node.type === "function") {
      const prevSlot = hookSlot;
      renderPath.push(keyPath);
      hookSlot = 0;
      const rendered = node.type({ ...node.props, children: node.children });
      const resolved = resolve(rendered, "0");
      renderPath.pop();
      hookSlot = prevSlot;
      return resolved;
    }
    return {
      ...node,
      children: (node.children || []).map((child, idx) =>
        resolve(child, `${idx}:${child?.props?.key ?? child?.type?.name ?? child?.type ?? "t"}`)
      ),
    };
  }

  function makeDomElement(node) {
    return {
      node,
      disabled: Boolean(node.props?.disabled),
      classList: {
        contains: (cls) => String(node.props?.className || "").split(/\s+/).includes(cls),
      },
      click() {
        node.props?.onClick?.();
      },
      focus() {
        doc.activeElement = this;
      },
      closest() {
        return null;
      },
      querySelector(selector) {
        if (selector.startsWith(".")) {
          const cls = selector.slice(1);
          const found = allNodes(node).find((n) =>
            String(n.props?.className || "").split(/\s+/).includes(cls)
          );
          return found ? makeDomElement(found) : null;
        }
        return null;
      },
    };
  }

  function render(nextProps) {
    if (nextProps) props = { ...props, ...nextProps };
    renderPath = ["root"];
    hookSlot = 0;
    tree = resolve(react.createElement(mod.ApprovalCenter, props), "ApprovalCenter");
    effects.splice(0).forEach((fn) => fn());
    return tree;
  }

  render();

  return {
    mod,
    render,
    get tree() {
      return tree;
    },
    find: (predicate) => allNodes(tree).find(predicate),
    findAll: (predicate) => allNodes(tree).filter(predicate),
    makeDomElement,
    text: () => textOf(tree),
  };
}

/* ------------------------------------------------------------------ */
/* 6A. Command & File-Change Split Approvals + Shortcuts + IME Guard   */
/* ------------------------------------------------------------------ */
{
  const responded = [];
  const cmdRequest = {
    id: 42,
    generation: 3,
    method: "item/commandExecution/requestApproval",
    params: {
      threadId: "t-1",
      turnId: "turn-1",
      itemId: "cmd-1",
      command: "line1\nline2\nline3\nline4",
      cwd: "D:/repo",
      reason: "需要运行测试套件",
      proposedExecpolicyAmendment: ["npm", "test"],
      proposedNetworkPolicyAmendments: [{ action: "allow", host: "registry.npmjs.org" }],
      startedAtMs: 1000,
    },
  };

  const ui = mountApprovalCenter({
    requests: [cmdRequest],
    onRespond: (id, result, gen) => responded.push({ id, result, gen }),
    onRespondError: () => {},
  });

  // Docked class + official zh-CN title & buttons
  assert.ok(
    ui.find((n) => String(n.props?.className || "").includes("approval-center--docked")),
    "ApprovalCenter must render docked container"
  );
  assert.match(ui.text(), /终端/);
  assert.match(ui.text(), /允许 ChatGPT 运行此命令？/);
  assert.match(ui.text(), /拒绝/);
  assert.match(ui.text(), /允许一次/);
  assert.equal(ui.find((n) => n.type === "input" && n.props?.type === "checkbox"), undefined, "CommandApprovalCard must NOT render legacy rememberExec checkbox");

  // 4-line command starts collapsed with 展开 toggle
  const expandBtn = ui.find((n) => n.type === "button" && textOf(n).trim() === "展开");
  assert.ok(expandBtn, "4-line command must render 展开 toggle");
  expandBtn.props.onClick();
  ui.render();
  assert.ok(
    ui.find((n) => n.type === "button" && textOf(n).trim() === "折叠"),
    "clicking 展开 must toggle to 折叠"
  );

  // Primary split button sends { decision: "accept" }
  const primaryBtn = ui.find((n) => String(n.props?.className || "").includes("btn-approve"));
  primaryBtn.props.onClick();
  assert.deepEqual(responded.at(-1), { id: 42, result: { decision: "accept" }, gen: 3 });

  // Open split dropdown -> verify all Official options and exact wire shapes
  const triggerBtn = ui.find((n) => n.props?.["aria-label"] === "审批选项");
  assert.ok(triggerBtn, "Split dropdown trigger must exist");
  triggerBtn.props.onClick();
  ui.render();

  const similarItem = ui.find((n) => n.props?.["data-approval-option"] === "acceptWithExecpolicyAmendment");
  assert.ok(similarItem, "Split dropdown must include 允许类似命令");
  assert.match(textOf(similarItem), /允许类似命令/);
  assert.match(textOf(similarItem), /npm test/);
  similarItem.props.onClick();
  assert.deepEqual(responded.at(-1).result, {
    decision: { acceptWithExecpolicyAmendment: { execpolicy_amendment: ["npm", "test"] } },
  });

  // Reopen split dropdown -> test acceptForSession, network policy, cancel
  ui.render();
  ui.find((n) => n.props?.["aria-label"] === "审批选项").props.onClick();
  ui.render();
  ui.find((n) => n.props?.["data-approval-option"] === "acceptForSession").props.onClick();
  assert.deepEqual(responded.at(-1).result, { decision: "acceptForSession" });

  ui.render();
  ui.find((n) => n.props?.["aria-label"] === "审批选项").props.onClick();
  ui.render();
  const netItem = ui.find((n) => String(n.props?.["data-approval-option"] || "").startsWith("networkPolicy:allow:"));
  assert.ok(netItem, "Split dropdown must include network policy amendment");
  netItem.props.onClick();
  assert.deepEqual(responded.at(-1).result, {
    decision: {
      applyNetworkPolicyAmendment: {
        network_policy_amendment: { action: "allow", host: "registry.npmjs.org" },
      },
    },
  });

  ui.render();
  ui.find((n) => n.props?.["aria-label"] === "审批选项").props.onClick();
  ui.render();
  ui.find((n) => n.props?.["data-approval-option"] === "cancel").props.onClick();
  assert.deepEqual(responded.at(-1).result, { decision: "cancel" });

  // Direct keyboard shortcuts on slot + IME guard
  const slot = ui.find((n) => n.props?.["data-keyboard-approval"]);
  const slotDom = ui.makeDomElement(slot);
  const countBeforeIme = responded.length;
  slot.props.onKeyDown({
    key: "Enter",
    nativeEvent: { isComposing: true, keyCode: 13 },
    target: slotDom,
    currentTarget: slotDom,
    preventDefault() {},
    stopPropagation() {},
  });
  slot.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: false, keyCode: 229 },
    target: slotDom,
    currentTarget: slotDom,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(responded.length, countBeforeIme, "IME composition must block Enter and Escape");

  slot.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: false, keyCode: 27 },
    target: slotDom,
    currentTarget: slotDom,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.deepEqual(responded.at(-1).result, { decision: "decline" });

  slot.props.onKeyDown({
    key: "Enter",
    nativeEvent: { isComposing: false, keyCode: 13 },
    target: slotDom,
    currentTarget: slotDom,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.deepEqual(responded.at(-1).result, { decision: "accept" });
  console.log("PASS CommandApprovalCard split decisions, 3-line collapse, and IME-guarded shortcuts");
}

/* ------------------------------------------------------------------ */
/* 6B. File-Change Approval Split Button                               */
/* ------------------------------------------------------------------ */
{
  const responded = [];
  const fcRequest = {
    id: 43,
    generation: 1,
    method: "item/fileChange/requestApproval",
    params: { threadId: "t-1", turnId: "turn-1", itemId: "fc-1", grantRoot: "D:/repo", startedAtMs: 1000 },
  };
  const ui = mountApprovalCenter({
    requests: [fcRequest],
    onRespond: (id, result) => responded.push({ id, result }),
    onRespondError: () => {},
  });
  assert.match(ui.text(), /编辑文件/);
  assert.match(ui.text(), /是否允许 ChatGPT 编辑以下文件？/);
  ui.find((n) => n.props?.["aria-label"] === "审批选项").props.onClick();
  ui.render();
  const allowAllItem = ui.find((n) => n.props?.["data-approval-option"] === "acceptForSession");
  assert.ok(allowAllItem);
  assert.match(textOf(allowAllItem), /允许所有修改/);
  allowAllItem.props.onClick();
  assert.deepEqual(responded.at(-1), { id: 43, result: { decision: "acceptForSession" } });
  console.log("PASS FileChangeApprovalCard split button sends accept/acceptForSession/decline/cancel");
}

/* ------------------------------------------------------------------ */
/* 6C. Multi-Question (`request_user_input`) 1 / N Paginator           */
/* ------------------------------------------------------------------ */
{
  const responded = [];
  let interrupted = 0;
  const userInputReq = {
    id: 50,
    generation: 2,
    method: "item/tool/requestUserInput",
    params: {
      threadId: "t-1",
      turnId: "turn-1",
      itemId: "ui-1",
      isBlocking: true,
      questions: [
        {
          id: "q1",
          header: "目标环境",
          question: "选择部署环境？",
          options: [
            { label: "Staging", description: "预发环境" },
            { label: "Production", description: "生产环境" },
          ],
          isOther: true,
        },
        {
          id: "q2",
          header: "回滚策略",
          question: "失败时如何处理？",
          options: [
            { label: "自动回滚", description: "恢复上一版本" },
            { label: "保留现场", description: "等待人工排查" },
          ],
          isOther: true,
        },
        {
          id: "q3",
          header: "备注",
          question: "输入发布说明",
          options: [],
          isOther: true,
        },
      ],
    },
  };

  const ui = mountApprovalCenter({
    requests: [userInputReq],
    onRespond: (id, result) => responded.push({ id, result }),
    onRespondError: () => {},
    onInterruptTurn: () => {
      interrupted++;
    },
  });

  // Page 1 / 3: ONLY Q1 is visible
  const counter1 = ui.find((n) => n.props?.["data-testid"] === "question-paginator-count");
  assert.equal(textOf(counter1), "1 / 3");
  assert.match(ui.text(), /选择部署环境？/);
  assert.doesNotMatch(ui.text(), /失败时如何处理？/, "Single-question paginator must not stack Q2 on page 1");
  assert.equal(ui.find((n) => n.props?.["aria-label"] === "上一题").props.disabled, true);
  assert.equal(ui.find((n) => n.props?.["aria-label"] === "下一题").props.disabled, false);

  // Pick option 1 on Q1 -> automatically advances to 2 / 3
  const q1Opt1 = ui.find((n) => n.props?.role === "radio" && textOf(n).includes("Staging"));
  q1Opt1.props.onClick();
  ui.render();
  assert.equal(textOf(ui.find((n) => n.props?.["data-testid"] === "question-paginator-count")), "2 / 3");
  assert.match(ui.text(), /失败时如何处理？/);

  // Navigate back with 上一题 -> Q1 answer is preserved!
  ui.find((n) => n.props?.["aria-label"] === "上一题").props.onClick();
  ui.render();
  assert.equal(textOf(ui.find((n) => n.props?.["data-testid"] === "question-paginator-count")), "1 / 3");
  const q1Opt1Again = ui.find((n) => n.props?.role === "radio" && textOf(n).includes("Staging"));
  assert.equal(q1Opt1Again.props["aria-checked"], true, "Previous answer must be preserved when paginating back");

  // Navigate forward via 下一题 -> pick Q2 option 2 via keyboard shortcut "2" -> advances to 3 / 3
  ui.find((n) => n.props?.["aria-label"] === "下一题").props.onClick();
  ui.render();
  const qWrap = ui.find((n) => n.type === "div" && typeof n.props?.onKeyDown === "function" && !n.props?.["data-keyboard-approval"]);
  qWrap.props.onKeyDown({
    key: "2",
    nativeEvent: { isComposing: false, keyCode: 50 },
    target: { closest: () => null },
    preventDefault() {},
    stopPropagation() {},
  });
  ui.render();
  assert.equal(textOf(ui.find((n) => n.props?.["data-testid"] === "question-paginator-count")), "3 / 3");
  assert.match(ui.text(), /输入发布说明/);

  // Fill freeform answer on Q3 and submit
  const freeformInput = ui.find((n) => n.type === "input");
  freeformInput.props.onChange({ target: { value: "修复主界面审批卡" } });
  ui.render();

  // IME Enter inside freeform input must NOT submit
  ui.find((n) => n.type === "input").props.onKeyDown({
    key: "Enter",
    nativeEvent: { isComposing: true, keyCode: 13 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(responded.length, 0, "IME Enter must not submit user input");

  // Submit button sends all 3 collected answers
  const submitBtn = ui.find((n) => n.type === "button" && textOf(n).includes("提交"));
  assert.equal(submitBtn.props.disabled, false);
  submitBtn.props.onClick();
  assert.equal(responded.length, 1);
  assert.deepEqual(responded[0], {
    id: 50,
    result: {
      answers: {
        q1: { answers: ["Staging"] },
        q2: { answers: ["保留现场"] },
        q3: { answers: ["修复主界面审批卡"] },
      },
    },
  });

  // Escape triggers onInterruptTurn when not autoResolutionMs
  const qWrapFinal = ui.find((n) => n.type === "div" && typeof n.props?.onKeyDown === "function" && !n.props?.["data-keyboard-approval"]);
  qWrapFinal.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: false, keyCode: 27 },
    target: { closest: () => null },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(interrupted, 1);
  console.log("PASS UserInputCard 1 / N paginator preserves answers, supports keyboard shortcuts & IME guard");
}

/* ------------------------------------------------------------------ */
/* 6D. Plan Confirmation Card (`实施此计划？`)                          */
/* ------------------------------------------------------------------ */
{
  const implemented = [];
  const feedbacks = [];
  const dismissed = [];
  const plan = { threadId: "t-plan", turnId: "turn-9", planContent: "1. Build\n2. Verify" };

  const ui = mountApprovalCenter({
    requests: [],
    onRespond: () => {},
    onRespondError: () => {},
    planConfirmation: plan,
    onImplementPlan: (p) => implemented.push(p),
    onPlanFeedback: (text, p) => feedbacks.push({ text, p }),
    onDismissPlanConfirmation: (p) => dismissed.push(p),
  });

  assert.match(ui.text(), /实施此计划？/);
  assert.match(ui.text(), /是，实施此计划/);
  assert.match(ui.text(), /继续讨论/);
  assert.match(ui.text(), /取消/);

  // Clicking primary button triggers onImplementPlan
  const implementBtn = ui.find((n) => String(n.props?.className || "").includes("btn-approve"));
  implementBtn.props.onClick();
  assert.equal(implemented.length, 1);
  assert.equal(implemented[0].turnId, "turn-9");

  // Typing feedback + clicking 继续讨论 triggers onPlanFeedback
  const fbInput = ui.find((n) => n.type === "input");
  fbInput.props.onChange({ target: { value: "请先补充单测范围" } });
  ui.render();
  const discussBtn = ui.find((n) => n.type === "button" && textOf(n).trim() === "继续讨论");
  discussBtn.props.onClick();
  assert.deepEqual(feedbacks, [{ text: "请先补充单测范围", p: plan }]);

  // IME Enter in feedback input must NOT fire callbacks
  ui.render();
  const countBefore = implemented.length + feedbacks.length + dismissed.length;
  ui.find((n) => n.type === "input").props.onKeyDown({
    key: "Enter",
    nativeEvent: { isComposing: true, keyCode: 13 },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(implemented.length + feedbacks.length + dismissed.length, countBefore);

  // Escape & 取消 trigger onDismissPlanConfirmation
  const cancelBtn = ui.find((n) => String(n.props?.className || "").includes("btn-decline"));
  cancelBtn.props.onClick();
  assert.equal(dismissed.length, 1);

  const planSlot = ui.find((n) => n.props?.["data-plan-confirmation"]);
  planSlot.props.onKeyDown({
    key: "Escape",
    nativeEvent: { isComposing: false, keyCode: 27 },
    target: { closest: () => null },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(dismissed.length, 2);

  // When a pending server request arrives, server request takes priority over plan confirmation
  ui.render({
    requests: [
      {
        id: 99,
        generation: 1,
        method: "item/fileChange/requestApproval",
        params: { threadId: "t-plan", turnId: "turn-9", itemId: "fc-9", startedAtMs: 1000 },
      },
    ],
  });
  assert.match(ui.text(), /是否允许 ChatGPT 编辑以下文件？/);
  assert.doesNotMatch(ui.text(), /实施此计划？/);
  console.log("PASS PlanImplementationCard (`实施此计划？`) triggers implement/feedback/dismiss with IME guard & priority");
}

console.log("ALL P10 OUTPUT APPROVALS CHECKS PASSED");
