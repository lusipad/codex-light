import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the production settings wrapper; child services remain in their own focused regressions.
const source = fs.readFileSync('src/components/SettingsView.tsx', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;
const nodes = node => node && typeof node === 'object' ? [node, ...(node.children ?? []).flatMap(nodes)] : [];
const content = node => typeof node === 'string' ? node : node && typeof node === 'object' ? (node.children ?? []).map(content).join('') : '';
const slugs = ['general-settings', 'notifications', 'import', 'profile', 'appearance', 'account', 'archived-chats', 'voice', 'storage',
  'agent', 'personalization', 'pets', 'keyboard-shortcuts', 'usage', 'plugins-settings', 'computer-use', 'appshots', 'browser-use',
  'hooks-settings', 'gateways', 'connections', 'cloud-settings', 'codex-cloud', 'code-review', 'git-settings', 'local-environments', 'worktrees'];
function mount(section) {
  const hooks = [], effects = [], calls = [], children = new Map(); let cursor = 0, tree;
  const react = { Fragment: 'fragment', createElement: (type, props, ...items) => ({ type, props: props ?? {}, children: items.flat(Infinity) }),
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
      return [hooks[i], value => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value; }]; },
    useRef(value) { return hooks[cursor++] ??= { current: value }; },
    useCallback(fn) { cursor++; return fn; }, useMemo(fn) { cursor++; return fn(); },
    useEffect(fn, deps) {
      const i = cursor++, previous = hooks[i];
      if (!previous || deps.some((value, index) => !Object.is(value, previous[index]))) {
        hooks[i] = deps; effects.push(fn);
      }
    },
  };
  const module = { exports: {} };
  const location = { href: 'https://codex.invalid/' };
  const window = { location, history: { state: null, replaceState(state, _, value) {
    this.state = state; location.href = new URL(value, location.href).href;
  } } };
  const management = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/pluginManagementLocation.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, { exports: management.exports, URL, URLSearchParams });
  const props = { initialSection: section, appServerStatus: { connected: true, binaryPath: 'codex', userAgent: 'test' }, models: [],
    activeWorkspaceRoot: 'D:/isolated', accountIdentity: 'isolated-account', archiveViewProps: {}, appearanceState: {}, notificationState: {},
    keyboardState: {}, gitPreferencesState: {}, codeReviewPreferencesState: {}, petPreferencesState: {}, externalImportsState: {},
    composerEnterBehavior: 'enter', composerEnterSaving: false, composerEnterError: null,
    followUp: { mode: 'steer', saving: false, error: '', onChange: value => calls.push(['follow-up', value]) },
    contextUsage: { visible: false, saving: false, error: '', onChange: value => calls.push(['context-usage', value]) },
    onSetComposerEnterBehavior: value => calls.push(['enter', value]), onConfigUpdated() {}, onRestartAppServer() {},
    onTogglePetVisible() {}, onRunEnvironmentCommand() {}, onNavigationGuardChange: guard => { props.guard = guard; },
  };
  vm.runInNewContext(code, { exports: module.exports, console, window, URL, setTimeout: () => 1, clearTimeout() {},
    navigator: { userAgent: 'Windows' }, document: { documentElement: { style: { removeProperty() {}, setProperty() {} } } },
    require(name) {
      if (name === 'react') return react;
      if (name === '../pluginManagementLocation') return management.exports;
      if (name.endsWith('/bridge')) return { isTauriRuntime: () => false, tauriInvoke: async (...args) => { calls.push(args); return null; }, tauriListen: async () => () => {} };
      if (name.endsWith('/config')) return { configRead: async () => { calls.push(['config/read']); return { config: {} }; }, getConfigValue: () => null, setConfigKeys: async () => { calls.push(['config/write']); } };
      return new Proxy({}, { get(_, key) { if (!children.has(key)) children.set(key, Object.defineProperty(() => null, 'name', { value: key })); return children.get(key); } });
    },
  });
  const render = () => { cursor = 0; tree = module.exports.SettingsView(props); return tree; };
  const flushEffects = () => effects.splice(0).forEach(effect => effect());
  render(); flushEffects(); render();
  return { props, calls, render, flushEffects, all: () => nodes(tree), by: fn => nodes(tree).find(fn), child: name => nodes(tree).find(n => n.type === children.get(name)) };
}
const cases = [], test = (name, fn) => cases.push([name, fn]);
test('Every section delegates persistence without unrelated wrapper reads/writes or global save controls', () => {
  for (const slug of slugs) { const page = mount(slug);
    assert.equal(page.calls.length, 0, `${slug} must not load legacy CLI/theme/preferences from settings wrapper`);
    assert.equal(page.all().some(n => n.type === 'button' && /保存更改|保存当前配置|放弃未保存修改|刷新配置/.test(content(n))), false, slug);
  }
});
test('Appearance is one dedicated instant-save surface', () => {
  const page = mount('appearance'); assert.equal(page.all().filter(n => n.type?.name === 'AppearanceSettings').length, 1);
  assert.equal(page.child('AppearanceSettings').props.state, page.props.appearanceState);
  assert.equal(page.all().some(n => /theme-swatch/.test(n.props.className ?? '')), false);
});
test('New sections begin at the top without resetting scroll for a blocked change', () => {
  const page = mount('keyboard-shortcuts');
  const pane = page.by(node => node.props.className === 'settings-right-content');
  const scroll = { scrollTop: 420 };
  pane.props.ref.current = scroll;
  const clickGeneral = () => page.by(node => node.props['data-settings-panel-slug'] === 'general-settings').props.onClick();
  const guardPage = mount('local-environments');
  const guardedScroll = { scrollTop: 280 };
  guardPage.by(node => node.props.className === 'settings-right-content').props.ref.current = guardedScroll;
  guardPage.child('LocalEnvironmentSettings').props.onNavigationGuardChange(() => false);
  guardPage.by(node => node.props['data-settings-panel-slug'] === 'general-settings').props.onClick();
  guardPage.render(); guardPage.flushEffects();
  assert.equal(guardedScroll.scrollTop, 280);
  clickGeneral(); page.render(); page.flushEffects();
  assert.equal(scroll.scrollTop, 0);
});
test('General keeps real external-open and Enter consumers without debug/reset cards', () => {
  const page = mount('general-settings'); assert.ok(page.child('GeneralOpenPreferences'));
  assert.ok(page.child('GeneralPermissionsSection'), '26.1120 renders Permissions section at top of General');
  assert.equal(page.child('GeneralPermissionsSection').props.cwd, 'D:/isolated');
  assert.equal(page.child('GeneralPermissionsSection').props.accountIdentity, 'isolated-account');
  assert.equal(content(page.by(n => n.props.className === 'card-subtitle-desc')), '设置应用语言和其他偏好');
  assert.equal(content(page.by(n => n.props.id === 'general-preferences-heading')), '常规');
  assert.equal(page.all().filter(n => n.props.className === 'settings-general-card').length, 2);
  const rowOrder = page.all().filter(n => ['show-context-window-usage', 'composer-enter-behavior', 'follow-up-mode'].includes(n.props.id));
  assert.deepEqual(rowOrder.map(n => n.props.id), ['show-context-window-usage', 'composer-enter-behavior', 'follow-up-mode']);
  assert.match(content(page.render()), /选择按 Enter 时是发送提示词还是换行/);
  const followUp = page.by(n => n.props.id === 'follow-up-mode');
  const buttons = nodes(followUp).filter(n => n.type === 'button');
  assert.equal(followUp.props.role, 'group');
  assert.deepEqual(buttons.map(n => content(n)), ['排队', '引导']);
  assert.deepEqual(buttons.map(n => n.props['aria-pressed']), [false, true]);
  buttons[1].props.onClick();
  assert.deepEqual(page.calls, [], 'confirmed same selection must not repeat the write');
  buttons[0].props.onClick();
  assert.deepEqual(page.calls.at(-1), ['follow-up', 'queue']);
  assert.equal(page.child('NotificationSettings'), undefined, '26.1120 moved local desktop notifications out of General');
  const notificationsPage = mount('notifications');
  assert.equal(notificationsPage.child('NotificationSettings')?.props.state, notificationsPage.props.notificationState, '26.1120 renders local desktop notifications inside Notifications');
  assert.ok(notificationsPage.child('AccountNotificationSettings'), 'notifications route also renders account notification settings');
  const remote = mount('notifications');
  assert.equal(remote.child('AccountNotificationSettings').props.connected, true);
  remote.props.appServerStatus = { ...remote.props.appServerStatus, connected: false }; remote.render();
  assert.equal(remote.child('AccountNotificationSettings').props.connected, false, 'pass current connection state without decoding scope');
  assert.doesNotMatch(content(page.render()), /App-Server|恢复出厂|自定义 Codex CLI/);
  const enter = page.by(n => n.props.id === 'composer-enter-behavior');
  assert.equal(enter.type.name, 'GeneralPreferenceSelect');
  enter.props.onChange('cmdAlways'); assert.deepEqual(page.calls, [['follow-up', 'queue'], ['enter', 'cmdAlways']]);
  page.props.followUp.error = '跟进设置失败'; page.render();
  page.by(n => n.type === 'button' && content(n) === '引导').props.onClick();
  assert.deepEqual(page.calls.at(-1), ['follow-up', 'steer'], 'same selection retries a failed write');
  page.props.followUp.saving = true; page.render();
  const lockedFollowUp = page.by(n => n.type === 'button' && content(n) === '排队');
  assert.equal(lockedFollowUp.props.disabled, true);
  lockedFollowUp.props.onClick();
  assert.deepEqual(page.calls.at(-1), ['follow-up', 'steer'], 'saving disables and fences extra changes');
  const usage = page.by(n => n.props.id === 'show-context-window-usage');
  assert.equal(usage.props.role, 'switch');
  assert.equal(usage.props.checked, false);
  usage.props.onChange({ target: { checked: true } });
  assert.deepEqual(page.calls.at(-1), ['context-usage', true]);
  page.props.composerEnterSaving = true; page.render();
  assert.equal(page.by(n => n.props.id === 'composer-enter-behavior').props.disabled, true);
  page.props.composerEnterError = '写入失败'; page.render(); assert.ok(page.by(n => n.props.role === 'alert' && content(n) === '写入失败'));
});
test('Search has official semantics, scoped find, clear and empty-result feedback', () => {
  const page = mount('general-settings');
  const search = page.by(n => n.props.role === 'searchbox');
  assert.ok(search); assert.equal(search.props.placeholder, '搜索'); assert.equal(search.props.autoFocus, true);
  let focused = 0, selected = 0, prevented = 0;
  search.props.ref.current = { focus() { focused++; }, select() { selected++; } };
  const shell = page.by(n => n.props.className === 'settings-center-shell');
  const event = { key: 'f', ctrlKey: true, nativeEvent: {}, preventDefault() { prevented++; }, stopPropagation() {} };
  shell.props.onKeyDown(event); assert.deepEqual([focused, selected, prevented], [1, 1, 1]);
  shell.props.onKeyDown({ ...event, nativeEvent: { isComposing: true } }); assert.equal(prevented, 1);
  search.props.onChange({ target: { value: '不存在的分区' } }); page.render();
  assert.ok(page.by(n => n.props.role === 'status' && content(n) === '未找到结果'));
  page.by(n => n.props['aria-label'] === '清除设置搜索').props.onClick(); page.render();
  assert.equal(page.by(n => n.props.role === 'searchbox').props.value, ''); assert.equal(focused, 2);
  search.props.onChange({ target: { value: '提示音' } }); page.render();
  assert.deepEqual(page.all().filter(n => n.props['data-settings-panel-slug']).map(n => n.props['data-settings-panel-slug']), ['notifications'], 'local sound search leads to Notifications');
});
test('Navigation uses current official Chinese and preserves all routes plus aliases', () => {
  const page = mount('appearance');
  const groupTitles = page.all().filter(n => n.props.className === 'settings-nav-group-title').map(content);
  assert.deepEqual(groupTitles, ['个人资料', '账户', '应用', '数据与隐私', '集成', '编码']);
  for (const label of ['个人资料', '账户', '使用情况和计费', '常规', '外观', '通知', '语音', '配置', '个性化', '迷你界面和智能伙伴', '键盘快捷键', '导入', '已归档的聊天', '设备存储', '钩子', '模型提供商', 'Git', '环境', '连接', '云端偏好设置', 'Codex 云端']) {
    assert.ok(page.by(n => n.type === 'button' && content(n) === label), label);
  }
  const profileButton = page.by(n => n.props['data-settings-panel-slug'] === 'profile');
  assert.ok(nodes(profileButton).some(n => n.props.className === 'settings-nav-profile-badge'), 'profile nav item has green badge slot');
  assert.ok(nodes(profileButton).some(n => n.props.className === 'settings-nav-external-arrow'), 'profile nav item has external arrow indicator');
  assert.equal(page.all().filter(n => /settings-nav-item/.test(n.props.className ?? '')).length, slugs.length);
  const search = page.by(n => n.type === 'input'); search.props.onChange({ target: { value: 'git' } }); page.render();
  assert.ok(page.all().filter(n => /settings-nav-item/.test(n.props.className ?? '')).length < slugs.length);
  assert.ok(mount('providers-models').child('GatewaysSettings'), 'providers-models routes to gateways');
  assert.ok(mount('experimental').child('AgentSettings'), 'CW-06: experimental routes to agent');
  const skillsRedirect = mount('skills-settings');
  assert.equal(skillsRedirect.child('SkillsMcpView').props.initialActiveTab, 'skills', 'skills-settings routes to plugins-settings?tab=skills');
  const cloud = mount('codex-cloud');
  assert.equal(cloud.child('CloudEnvironmentsView').props.embedded, true);
  assert.equal(cloud.all().filter(n => n.props.className === 'panel-page-header').length, 0, 'cloud workface owns its list/detail heading');
});
test('Dedicated state, service scopes and navigation guards survive wrapper correction', () => {
  const page = mount('worktrees'); assert.ok(page.child('WorktreeSettings')); assert.doesNotMatch(content(page.render()), /尚未接入实际执行器/);
  const review = mount('code-review'); assert.equal(review.child('CodeReviewSettings').props.state, review.props.codeReviewPreferencesState);
  assert.ok(review.child('CodeReviewSettings').props.providerScope.includes('isolated-account'));
  const profile = mount('profile'); const guard = () => false;
  profile.child('ProfileSettings').props.onNavigationGuardChange(guard);
  profile.by(n => n.type === 'button' && content(n) === 'Git').props.onClick(); profile.render(); assert.ok(profile.child('ProfileSettings'));
  profile.child('ProfileSettings').props.onNavigationGuardChange(null);
  profile.by(n => n.type === 'button' && content(n) === 'Git').props.onClick(); profile.render(); assert.ok(profile.child('GitSettings'));
  assert.equal(profile.calls.length, 0);
});
test('Grouped navigation arrows activate adjacent visible buttons without wrapping', () => {
  const page = mount('profile'); const nav = page.by(n => n.props.className === 'settings-nav-groups');
  const sequence = page.all().filter(n => /settings-nav-item/.test(n.props.className ?? ''));
  const activated = []; const buttons = sequence.map((node, index) => ({ focus: () => activated.push(['focus', index]), click: () => node.props.onClick() }));
  let prevented = 0;
  const event = (key, index) => ({ key, nativeEvent: {}, preventDefault: () => prevented++, target: { closest: () => buttons[index] }, currentTarget: { querySelectorAll: () => buttons } });
  nav.props.onKeyDown(event('ArrowDown', 0)); page.render(); assert.ok(page.child('AccountSettings')); assert.deepEqual(activated, [['focus', 1]]);
  nav.props.onKeyDown(event('ArrowUp', 0)); page.render(); assert.equal(activated.length, 1);
  nav.props.onKeyDown(event('ArrowUp', 1)); page.render(); assert.equal(page.child('AccountSettings'), undefined); assert.ok(page.child('ProfileSettings')); assert.deepEqual(activated, [['focus', 1], ['focus', 0]]);
  const appearanceIdx = sequence.findIndex(n => n.props['data-settings-panel-slug'] === 'appearance');
  nav.props.onKeyDown(event('ArrowDown', appearanceIdx)); page.render(); assert.ok(page.child('NotificationSettings')); assert.ok(page.child('AccountNotificationSettings'));
  nav.props.onKeyDown(event('Tab', 0)); assert.equal(prevented, 4);
});
test('GeneralPermissionsSection binds Full access to real sandbox_mode with confirmation modal', () => {
  const openSource = fs.readFileSync('src/components/GeneralOpenPreferences.tsx', 'utf8');
  const openCode = ts.transpileModule(openSource, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
  } }).outputText;
  const hooks = [], changes = []; let cursor = 0, tree, updated = 0, reloaded = 0;
  const react = { Fragment: 'fragment', createElement: (type, props, ...items) => ({ type, props: props ?? {}, children: items.flat(Infinity) }),
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
      return [hooks[i], value => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value; }]; },
    useRef(value) { return hooks[cursor++] ??= { current: value }; },
    useEffect() {},
  };
  let sandboxValue = 'workspace-write', lockedReason = null, loadError = null, allowFull = true;
  const agentConfig = () => ({
    fields: [{ key: 'sandbox_mode', value: sandboxValue, disabled: Boolean(lockedReason), lockedReason,
      options: allowFull ? [{ value: 'read-only', label: '只读' }, { value: 'workspace-write', label: '工作空间写入' }, { value: 'danger-full-access', label: '完整访问权限' }]
        : [{ value: 'read-only', label: '只读' }, { value: 'workspace-write', label: '工作空间写入' }] }],
    loading: false, pendingKey: null, errors: loadError ? { _load: loadError } : {},
    async change(key, value) { changes.push([key, value]); sandboxValue = value; return true; },
    reload() { reloaded++; },
  });
  const mod = { exports: {} };
  vm.runInNewContext(openCode, { exports: mod.exports, require(name) {
    if (name === 'react') return react;
    if (name === '../agentConfiguration') return { useAgentConfiguration: agentConfig };
    if (name === '../bridge') return { isTauriRuntime: () => false, tauriInvoke: async () => null };
    return {};
  } });
  const render = () => { cursor = 0; tree = mod.exports.GeneralPermissionsSection({ cwd: 'D:/isolated', accountIdentity: 'u1', onConfigUpdated: () => { updated++; } }); return tree; };
  const all = () => nodes(tree);
  render();
  const def = all().find(n => n.props.id === 'general-default-permissions');
  assert.equal(def.props.checked, true); assert.equal(def.props.disabled, true);
  const full = () => all().find(n => n.props.id === 'general-full-access');
  assert.equal(full().props.checked, false); assert.equal(full().props.disabled, false);
  // Toggling ON opens confirmation dialog without writing yet.
  full().props.onChange({ target: { checked: true } }); render();
  assert.equal(changes.length, 0);
  assert.ok(all().find(n => n.props.role === 'dialog' && content(n).includes('要启用完整访问权限吗？')));
  // Cancel closes without writing.
  all().find(n => n.type === 'button' && content(n) === '取消').props.onClick(); render();
  assert.equal(all().find(n => n.props.role === 'dialog'), undefined); assert.equal(changes.length, 0);
  // Re-open and confirm writes danger-full-access.
  full().props.onChange({ target: { checked: true } }); render();
  all().find(n => n.type === 'button' && content(n) === '确认').props.onClick(); render();
  assert.deepEqual(changes.at(-1), ['sandbox_mode', 'danger-full-access']);
  assert.equal(full().props.checked, true);
  // Toggling OFF writes workspace-write directly.
  full().props.onChange({ target: { checked: false } }); render();
  assert.deepEqual(changes.at(-1), ['sandbox_mode', 'workspace-write']);
  assert.equal(full().props.checked, false);
  // Restricted requirements disable full-access toggle.
  allowFull = false; render();
  assert.equal(full().props.disabled, true);
  // Load error shows retry button.
  allowFull = true; loadError = '读取失败'; render();
  const retry = all().find(n => n.type === 'button' && content(n) === '重试');
  assert.ok(retry); retry.props.onClick(); assert.equal(reloaded, 1);
});
let failed = 0;
for (const [name, run] of cases) { try { run(); console.log(`PASS ${name}`); } catch (error) { failed++; console.error(`FAIL ${name}: ${error.message}`); } }
if (failed) process.exitCode = 1; else console.log('PASS production settings shell correction (not visual/native/full settings acceptance)');
