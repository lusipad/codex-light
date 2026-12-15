import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function transpileCjs(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  return ts.transpileModule(source, {
    fileName: filePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
}

function loadModule(filePath, mocks = {}) {
  const code = transpileCjs(filePath);
  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require(specifier) {
      if (specifier in mocks) return mocks[specifier];
      throw new Error(`Unexpected require: ${specifier}`);
    },
    console,
    Promise,
    Set,
    Map,
    Array,
    Object,
    JSON,
    Date,
    Math,
    Error,
    String,
    Number,
    Boolean,
    RegExp,
    URL,
  };
  vm.runInNewContext(code, sandbox, { filename: filePath });
  return mod.exports;
}

// 1. modelProviders.ts behavior
{
  const rpcCalls = [];
  const configWrites = [];
  let rpcResponse = {
    data: [
      { id: "openai", name: "OpenAI", canEdit: false, settings: { type: "openai" } },
      { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", canEdit: true },
    ],
    defaultProviderId: "openai",
    canChangeDefault: true,
  };
  let rpcShouldFailUnsupported = false;
  let configData = {
    model_provider: "openai",
    model_providers: {
      local_vllm: { name: "Local vLLM", base_url: "http://127.0.0.1:8000/v1", wire_api: "responses" },
    },
  };
  let requirementsData = null;

  const mp = loadModule("src/modelProviders.ts", {
    "./bridge": {
      callAppServer: async (method, params) => {
        rpcCalls.push({ method, params });
        if (method === "modelProvider/list") {
          if (rpcShouldFailUnsupported) throw new Error("JSON-RPC error -32601: method not found");
          return rpcResponse;
        }
        if (method === "modelProvider/default/set") {
          if (rpcShouldFailUnsupported) throw new Error("JSON-RPC error -32601: method not found");
          return {};
        }
        throw new Error(`Unexpected method: ${method}`);
      },
    },
    "./config": {
      configRead: async () => ({ config: configData }),
      configRequirementsRead: async () => ({ requirements: requirementsData }),
      configBatchWrite: async (edits, opts) => {
        configWrites.push({ edits, opts });
        return {};
      },
    },
  });

  // 1a. Merges RPC + config.toml without writing anything
  const snap = await mp.loadModelProviders("D:/repo");
  assert.equal(snap.source, "rpc");
  assert.equal(snap.defaultProviderId, "openai");
  assert.equal(snap.canChangeDefault, true);
  assert.equal(snap.managedProviderId, null);
  assert.deepEqual(
    [...snap.providers.map((p) => p.id)],
    ["openai", "deepseek", "local_vllm"]
  );
  assert.equal(configWrites.length, 0, "loadModelProviders must be strictly read-only");

  // 1b. Falls back to config.toml when RPC unsupported
  rpcShouldFailUnsupported = true;
  const fallbackSnap = await mp.loadModelProviders();
  assert.equal(fallbackSnap.source, "config");
  assert.equal(fallbackSnap.defaultProviderId, "openai");
  assert.deepEqual(
    [...fallbackSnap.providers.map((p) => p.id)],
    ["openai", "local_vllm"]
  );

  // 1c. Respects enterprise managed lock
  requirementsData = { modelProvider: "corp_gateway" };
  const lockedSnap = await mp.loadModelProviders();
  assert.equal(lockedSnap.managedProviderId, "corp_gateway");
  assert.equal(lockedSnap.defaultProviderId, "corp_gateway");
  assert.equal(lockedSnap.canChangeDefault, false);
  assert.ok(lockedSnap.providers.some((p) => p.id === "corp_gateway"));
  requirementsData = null;

  // 1d. resolveEffectiveModelProvider semantics
  const tempRes = mp.resolveEffectiveModelProvider({
    temporaryProviderId: "deepseek",
    defaultProviderId: "openai",
    managedProviderId: null,
  });
  assert.equal(tempRes.effectiveProviderId, "deepseek");
  assert.equal(tempRes.isTemporary, true);
  assert.equal(tempRes.canSwitch, true);

  const sameAsDefault = mp.resolveEffectiveModelProvider({
    temporaryProviderId: "openai",
    defaultProviderId: "openai",
    managedProviderId: null,
  });
  assert.equal(sameAsDefault.effectiveProviderId, "openai");
  assert.equal(sameAsDefault.isTemporary, false);

  const managedRes = mp.resolveEffectiveModelProvider({
    temporaryProviderId: "deepseek",
    defaultProviderId: "openai",
    managedProviderId: "corp_gateway",
  });
  assert.equal(managedRes.effectiveProviderId, "corp_gateway");
  assert.equal(managedRes.isTemporary, false);
  assert.equal(managedRes.canSwitch, false);

  // 1e. setDefaultModelProvider uses RPC first, falls back to configBatchWrite on -32601
  rpcShouldFailUnsupported = false;
  await mp.setDefaultModelProvider("deepseek");
  assert.equal(rpcCalls[rpcCalls.length - 1].method, "modelProvider/default/set");
  assert.deepEqual({ ...rpcCalls[rpcCalls.length - 1].params }, { providerId: "deepseek" });
  assert.equal(configWrites.length, 0);

  rpcShouldFailUnsupported = true;
  await mp.setDefaultModelProvider("local_vllm");
  assert.equal(configWrites.length, 1);
  assert.equal(configWrites[0].edits[0].keyPath, "model_provider");
  assert.equal(configWrites[0].edits[0].value, "local_vllm");

  console.log("PASS MP01: modelProviders load, fallback, managed lock, resolve, and default write");
}

// 2. modelCatalog.ts modelProvider forwarding + backward-compatible fallback
{
  const listCalls = [];
  let rejectModelProviderField = false;

  const catalog = loadModule("src/modelCatalog.ts", {
    "./bridge": {
      callAppServer: async (method, params) => {
        assert.equal(method, "model/list");
        listCalls.push(params);
        if (rejectModelProviderField && "modelProvider" in params) {
          throw new Error("unknown field `modelProvider`");
        }
        return {
          data: [
            {
              id: params.modelProvider ? `${params.modelProvider}-model` : "gpt-5.4",
              model: params.modelProvider ? `${params.modelProvider}-model` : "gpt-5.4",
              displayName: params.modelProvider ? `${params.modelProvider} Model` : "GPT-5.4",
              isDefault: true,
              hidden: false,
            },
          ],
          nextCursor: null,
        };
      },
    },
    "./modelCapabilities": {
      normalizeModelListEntry: (entry) => entry,
    },
  });

  // 2a. Default call omits modelProvider
  const defModels = await catalog.loadModelCatalog();
  assert.equal("modelProvider" in listCalls[0], false, "default loadModelCatalog omits modelProvider");
  assert.equal(defModels[0].id, "gpt-5.4");

  // 2b. Temporary provider passes modelProvider
  const tempModels = await catalog.loadModelCatalog("deepseek");
  assert.equal(listCalls[1].modelProvider, "deepseek");
  assert.equal(tempModels[0].id, "deepseek-model");

  // 2c. Older app-server rejecting modelProvider falls back cleanly
  rejectModelProviderField = true;
  const fallbackModels = await catalog.loadModelCatalog("deepseek");
  assert.equal(listCalls[2].modelProvider, "deepseek");
  assert.equal("modelProvider" in listCalls[3], false);
  assert.equal(fallbackModels[0].id, "gpt-5.4");

  console.log("PASS MP02: modelCatalog forwards modelProvider and falls back on older app-server");
}

// 3. modelSelection.ts skips config.toml default write when temporaryModelProvider is active
{
  const src = fs.readFileSync("src/modelSelection.ts", "utf8");
  assert.ok(src.includes("temporaryModelProvider?: string | null"), "UseModelSelectionOptions exposes temporaryModelProvider");
  assert.ok(
    src.includes("if (persistAsDefault && !target.temporaryModelProvider)"),
    "modelSelection skips model_preferences_write_default during temporary provider override"
  );
  assert.ok(
    src.includes(":provider:${temporaryModelProvider}"),
    "draft selection key is scoped per temporary provider"
  );
  console.log("PASS MP03: modelSelection isolates draft state and never writes config.toml on temporary provider");
}

// 4. ModelSelector.tsx & GatewaysSettings.tsx UI contract
{
  const selectorSrc = fs.readFileSync("src/components/ModelSelector.tsx", "utf8");
  assert.ok(selectorSrc.includes("临时·"), "ModelSelector renders temporary provider indicator");
  assert.ok(selectorSrc.includes('view === "providers"'), "ModelSelector includes dedicated providers sub-view");
  assert.ok(selectorSrc.includes("点击即可临时切换，不修改 config.toml"), "ModelSelector explains zero-config temporary switch");
  assert.ok(selectorSrc.includes("设为默认"), "ModelSelector exposes explicit opt-in set default");
  assert.ok(selectorSrc.includes("恢复默认"), "ModelSelector exposes restore default");

  const gatewaysSrc = fs.readFileSync("src/components/GatewaysSettings.tsx", "utf8");
  assert.ok(gatewaysSrc.includes("temporaryProviderId"), "GatewaysSettings accepts temporaryProviderId");
  assert.ok(gatewaysSrc.includes("临时切换（不改配置）"), "GatewaysSettings menu exposes temporary switch");
  assert.ok(gatewaysSrc.includes("设为默认（写入配置）"), "GatewaysSettings menu distinguishes persistent default write");
  assert.ok(gatewaysSrc.includes("恢复默认提供商"), "GatewaysSettings temporary banner allows one-click restore");
  console.log("PASS MP04: ModelSelector and GatewaysSettings expose temporary & default provider controls");
}

// 5. App.tsx wiring contract (AST verification)
{
  const appSrc = fs.readFileSync("src/App.tsx", "utf8");
  const ast = ts.createSourceFile("App.tsx", appSrc, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const decls = new Map();
  function collect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      decls.set(node.name.text, node.initializer.getText(ast));
    }
    ts.forEachChild(node, collect);
  }
  collect(ast);

  const tempHandler = decls.get("handleSelectTemporaryModelProvider") || "";
  assert.ok(tempHandler.length > 0, "handleSelectTemporaryModelProvider exists in App.tsx");
  assert.ok(!tempHandler.includes("setDefaultModelProvider"), "temporary switch never calls setDefaultModelProvider");
  assert.ok(!tempHandler.includes("configBatchWrite"), "temporary switch never calls configBatchWrite");
  assert.ok(!tempHandler.includes("model_preferences_write_default"), "temporary switch never writes model preferences");

  const sendSrc = decls.get("handleSendMessage") || "";
  assert.ok(sendSrc.includes("modelProvider: temporaryProvider"), "handleSendMessage passes temporary modelProvider to thread/start");

  const goalSrc = decls.get("handleSaveGoal") || "";
  assert.ok(goalSrc.includes("modelProvider: temporaryProvider"), "handleSaveGoal passes temporary modelProvider to thread/start");

  const refreshSrc = decls.get("refreshModels") || "";
  assert.ok(refreshSrc.includes("loadModelCatalog(providerArg)"), "refreshModels forwards active provider to loadModelCatalog");

  console.log("PASS MP05: App.tsx temporary switch is memory-only and forwards modelProvider to model/list & thread/start");
}

console.log("ALL MODEL PROVIDER SWITCH CHECKS PASSED");
