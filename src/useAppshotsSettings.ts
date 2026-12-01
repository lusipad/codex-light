import { useEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriListen } from "./bridge";
import { invalidateLocalAppshotsAccessCache, readLocalAppshotsAccess, type AppshotsAccess } from "./appshotsAccess";
import { serviceErrorMessage } from "./chatgptService";
import { readAppshotsSettings, readAppshotsDestination, setAppshotsHotkey, writeAppshotsDestination, writeAppshotsSoundEnabled,
  type AppshotsSettingsSnapshot, type AppshotsHotkey, type AppshotsDestination } from "./appshotsSettings";

interface SettingsView {
  token: object;
  snapshot: AppshotsSettingsSnapshot | null;
  access: AppshotsAccess | null;
  destination: string;
  destinationPending: boolean;
  destinationError: string | null;
  soundEnabled: boolean;
  soundPending: boolean;
  soundError: string | null;
  hotkeyPending: boolean;
  hotkeyError: string | null;
  readError: string | null;
}
interface Actions {
  token: object;
  hotkey: (value: AppshotsHotkey) => void;
  destination: (value: AppshotsDestination) => void;
  sound: (value: boolean) => void;
}

export function useAppshotsSettings({ scope, connected, onError, onRetryEntry }: {
  scope: string; connected: boolean; onError?: (message: string) => void; onRetryEntry?: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const supportedHost = isTauriRuntime() && navigator.platform.startsWith("Win");
  const enabled = connected && supportedHost;
  const key = JSON.stringify([scope, enabled, revision]);
  const lifetime = useRef({ key });
  if (lifetime.current.key !== key) lifetime.current = { key };
  const token = lifetime.current;
  const notify = useRef(onError); notify.current = onError;
  const retryEntry = useRef(onRetryEntry); retryEntry.current = onRetryEntry;
  const [view, setView] = useState<SettingsView | null>(null);
  const actions = useRef<Actions | null>(null);
  // Keep old and new scopes' config writes serialized; cancellation cannot undo a write
  // already delivered to app-server. A new choice always gets a fresh CAS version.
  const configWriteQueue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController(), signal = controller.signal;
    let access: AppshotsAccess | null = null, snapshot: AppshotsSettingsSnapshot | null = null;
    let destination = "automatic", confirmedDestination = "automatic", hotkeyPending = false, hotkeyError: string | null = null;
    let destinationError: string | null = null;
    let soundEnabled = true, confirmedSoundEnabled = true, soundError: string | null = null;
    let readError: string | null = null;
    let destinationWrites = 0, destinationVersion = 0, soundWrites = 0, soundVersion = 0, readVersion = 0, stateVersion = 0;
    const unlisten: (() => void)[] = [];
    const current = () => lifetime.current === token && !signal.aborted;
    const publish = () => {
      if (current()) {
        setView({
          token, access, snapshot, destination,
          destinationPending: destinationWrites > 0, destinationError,
          soundEnabled,
          soundPending: soundWrites > 0, soundError,
          hotkeyPending, hotkeyError, readError,
        });
      }
    };
    const report = (cause: unknown) => {
      if (!current()) return;
      readError = serviceErrorMessage(cause);
      publish();
      if (snapshot?.eligible === true && snapshot.ownerState === "active" && snapshot.supported === true) notify.current?.(readError);
    };
    const reload = async () => {
      if (!current()) return;
      if (hotkeyPending || destinationWrites || soundWrites) { return; }
      const request = ++readVersion;
      try {
        const nextAccess = await readLocalAppshotsAccess(signal, "windows", { preferCachedBootstrap: true });
        if (!current() || request !== readVersion) return;
        readError = null;
        access = nextAccess;
        if (access.enabled !== true) { snapshot = null; publish(); return; }
        const next = await readAppshotsDestination(access.identity, signal);
        if (!current() || request !== readVersion) return;
        snapshot = next;
        confirmedDestination = next.destination; destination = next.destination;
        confirmedSoundEnabled = typeof next.soundEnabled === "boolean" ? next.soundEnabled : true;
        soundEnabled = confirmedSoundEnabled;
        publish();
      } catch (cause) { if (request === readVersion) report(cause); }
    };
    const afterWrite = () => {
      publish();
      if (!hotkeyPending && !destinationWrites && !soundWrites) { void reload(); }
    };
    const runtimeSince = (next: AppshotsSettingsSnapshot, started: number) => snapshot && stateVersion !== started
      ? { ...next, supported: snapshot.supported, registration: snapshot.registration } : next;
    const qualified = () => current() && access?.enabled === true && snapshot?.eligible === true
      && snapshot.ownerState === "active" && snapshot.supported === true;
    actions.current = {
      token,
      hotkey: value => {
        if (!qualified() || hotkeyPending || !snapshot || !access) return;
        hotkeyError = null;
        if (snapshot.configuredHotkey === value) { publish(); return; }
        const identity = access.identity, startedState = stateVersion;
        hotkeyPending = true; readVersion++; publish();
        void (async () => {
          try {
            const fresh = await readLocalAppshotsAccess(signal, "windows");
            if (!current()) return;
            if (fresh.enabled !== true || fresh.identity.accountId !== identity.accountId || fresh.identity.userId !== identity.userId || fresh.identity.generation !== identity.generation) {
              access = fresh; snapshot = null; throw Error("应用快照账号或资格已变化。");
            }
            snapshot = runtimeSince(await setAppshotsHotkey(identity, value, signal), startedState);
          } catch (cause) {
            if (!current()) return;
            hotkeyError = serviceErrorMessage(cause);
            try { const startedRead = stateVersion; snapshot = runtimeSince(await readAppshotsSettings(identity, signal), startedRead); } catch { /* Keep the actual error and last confirmed selection. */ }
          } finally {
            if (current()) { hotkeyPending = false; afterWrite(); }
          }
        })();
      },
      destination: value => {
        if (!qualified() || !snapshot || !access) return;
        const identity = access.identity, request = ++destinationVersion, startedState = stateVersion;
        destination = value; destinationError = null; destinationWrites++; readVersion++; publish();
        const write = async () => {
          if (!current()) return;
          try {
            const result = await writeAppshotsDestination(identity, value, signal);
            if (!current()) return;
            confirmedDestination = result.effective.destination;
            if (request !== destinationVersion) return;
            const next = runtimeSince(result.effective, startedState);
            // A destination result does not acknowledge a separate hotkey write.
            snapshot = snapshot ? { ...next, configuredHotkey: snapshot.configuredHotkey,
              configuredHotkeyDefaulted: snapshot.configuredHotkeyDefaulted } : next;
            destination = confirmedDestination;
            destinationError = null;
          } catch {
            if (!current() || request !== destinationVersion) return;
            destination = confirmedDestination;
            destinationError = "无法保存应用快照目标目标";
            notify.current?.("无法保存应用快照目标目标");
          } finally {
            destinationWrites--;
            if (current()) afterWrite();
          }
        };
        const queued = configWriteQueue.current.then(write, write);
        configWriteQueue.current = queued.catch(() => {});
      },
      sound: value => {
        if (!qualified() || soundWrites > 0 || !snapshot || !access) return;
        const identity = access.identity, request = ++soundVersion, startedState = stateVersion;
        soundEnabled = value; soundError = null; soundWrites++; readVersion++; publish();
        const write = async () => {
          if (!current()) return;
          try {
            const result = await writeAppshotsSoundEnabled(identity, value, signal);
            if (!current()) return;
            confirmedSoundEnabled = typeof result.effective.soundEnabled === "boolean" ? result.effective.soundEnabled : value;
            if (request !== soundVersion) return;
            const next = runtimeSince(result.effective, startedState);
            // A sound result does not acknowledge a separate hotkey write.
            snapshot = snapshot ? { ...next, configuredHotkey: snapshot.configuredHotkey,
              configuredHotkeyDefaulted: snapshot.configuredHotkeyDefaulted } : next;
            soundEnabled = confirmedSoundEnabled;
            soundError = null;
          } catch {
            if (!current() || request !== soundVersion) return;
            soundEnabled = confirmedSoundEnabled;
            soundError = "无法保存应用快照音效设置，请重试。";
            notify.current?.(soundError);
          } finally {
            soundWrites--;
            if (current()) afterWrite();
          }
        };
        const queued = configWriteQueue.current.then(write, write);
        configWriteQueue.current = queued.catch(() => {});
      },
    };
    void (async () => {
      try {
        const entry = await tauriListen<{ type?: string; supported?: boolean; registration?: string }>("appshots:entry", event => {
          if (!current() || event?.type !== "state") return;
          if (typeof event.supported === "boolean" && ["none", "pending", "ready"].includes(event.registration ?? "")) {
            stateVersion++;
            if (snapshot) { snapshot = { ...snapshot, supported: event.supported,
              registration: event.registration as AppshotsSettingsSnapshot["registration"] }; publish(); }
          }
          if (!hotkeyPending && !destinationWrites && !soundWrites) void reload();
        });
        if (!current()) { entry(); return; } unlisten.push(entry);
        const identity = await tauriListen("chatgpt-service:invalidated", () => {
          if (!current()) return;
          invalidateLocalAppshotsAccessCache();
          controller.abort(); setView(null); setRevision(value => value + 1);
        });
        if (!current()) { identity(); return; } unlisten.push(identity);
        const changes = await tauriListen("appshots-settings-changed", () => { if (current()) void reload(); });
        if (!current()) { changes(); return; } unlisten.push(changes);
        await reload();
      } catch (cause) { report(cause); }
    })();
    return () => { controller.abort(); unlisten.forEach(stop => stop()); if (actions.current?.token === token) actions.current = null; };
  }, [key]);

  const current = view?.token === token && enabled ? view : null;
  const available = current?.access?.enabled === true && current.snapshot?.eligible === true
    && current.snapshot.ownerState === "active" && current.snapshot.supported === true;
  const unavailableMessage = !supportedHost ? "当前平台不支持原生应用快照。"
    : !connected ? "连接已断开，重新连接后即可读取设置。"
    : current?.readError ?? (!current ? "正在读取应用快照设置…"
      : current.access?.enabled === false ? "当前账号或工作区未启用应用快照。"
      : current.access?.enabled !== true ? "无法确认应用快照使用资格。"
      : "原生应用快照功能尚未就绪。");
  return {
    available,
    unavailableMessage,
    onRetry: enabled && current && !available
      ? () => {
        invalidateLocalAppshotsAccessCache();
        setRevision(value => value + 1);
        retryEntry.current?.();
      } : undefined,
    configuredHotkey: current?.snapshot?.configuredHotkey ?? null,
    supported: current?.snapshot?.supported ?? null,
    hotkeyPending: current?.hotkeyPending ?? false,
    hotkeyError: current?.hotkeyError ?? null,
    destination: current?.destination ?? "automatic",
    destinationPending: current?.destinationPending ?? false,
    destinationError: current?.destinationError ?? null,
    soundEnabled: current?.soundEnabled ?? true,
    soundPending: current?.soundPending ?? false,
    soundError: current?.soundError ?? null,
    miniFeature: current?.access?.miniFeature ?? null,
    onHotkeyChange: (value: AppshotsHotkey) => { if (actions.current?.token === token) actions.current.hotkey(value); },
    onDestinationChange: (value: AppshotsDestination) => { if (actions.current?.token === token) actions.current.destination(value); },
    onSoundEnabledChange: (value: boolean) => { if (actions.current?.token === token) actions.current.sound(value); },
  };
}
