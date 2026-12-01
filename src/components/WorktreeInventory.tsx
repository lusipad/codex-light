import React, { useEffect, useRef, useState } from "react";
import { tauriInvoke, tauriListen } from "../bridge";
import { baseNameFsPath } from "../fsClient";
import type { GitStatusInfo } from "../types";
import { cwdInWorktree, loadWorktreeConversations, removeWorktreeWithConversations, type WorktreeConversation } from "../worktreeRemoval";
import { WORKTREE_PREFERENCES_EVENT, WORKTREE_ROOT_UPDATED_EVENT, type WorktreePreferenceSnapshot } from "./WorktreeSettings";
import "./WorktreeSettings.css";

interface InventoryRecord {
  path: string;
  gitDir?: string;
  repoPath: string;
  ownerThreadId?: string | null;
}

interface Inventory {
  records: InventoryRecord[];
  errors: { path: string; message: string }[];
}

function formatWorktreeLabel(worktreePath: string, repoName: string): string {
  const parts = worktreePath.replace(/\\/g, "/").split("/").filter(Boolean);
  const last = parts.at(-1) ?? "";
  const parent = parts.at(-2);
  if (parent && repoName) {
    if (parent === repoName) return last;
    if (last === repoName) return parent;
  }
  return last || worktreePath;
}

function SpinnerIcon() {
  return (
    <svg className="worktree-inline-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M14.0219 8.22363C14.3094 8.25975 14.5128 8.52209 14.477 8.80957C14.0729 12.0322 11.311 14.5222 7.96723 14.5225C6.11053 14.5225 4.40157 13.752 3.19184 12.5146V13.9961C3.19184 14.286 2.9564 14.5215 2.66645 14.5215C2.37668 14.5213 2.14106 14.2859 2.14106 13.9961V11.4961C2.14122 10.9303 2.60064 10.4709 3.16645 10.4707H5.66645C5.9563 10.4707 6.19167 10.7063 6.19184 10.9961C6.19184 11.286 5.9564 11.5215 5.66645 11.5215H3.70356C4.72588 12.7119 6.27317 13.4717 7.96723 13.4717C10.7796 13.4715 13.0975 11.3782 13.436 8.67871C13.4724 8.39145 13.7345 8.18763 14.0219 8.22363Z"
        fill="currentColor"
      />
      <path
        d="M13.3334 1.47461C13.6234 1.47461 13.8588 1.71005 13.8588 2V4.5C13.8588 5.06609 13.3995 5.52539 12.8334 5.52539H10.3334C10.0435 5.52534 9.80805 5.28992 9.80805 5C9.80805 4.71008 10.0435 4.47466 10.3334 4.47461H12.2905C11.2691 3.28567 9.72356 2.52743 8.03168 2.52734C5.22176 2.52746 2.90507 4.61922 2.56684 7.31738C2.53053 7.60481 2.26843 7.80851 1.9809 7.77246C1.69351 7.73623 1.48997 7.47397 1.52582 7.18652C1.9297 3.96546 4.69011 1.47668 8.03168 1.47656C9.88918 1.47665 11.5991 2.24798 12.8081 3.4873V2C12.8081 1.71008 13.0435 1.47466 13.3334 1.47461Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronDownIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M11.6289 6.29537C11.8339 6.09035 12.166 6.09035 12.3711 6.29537C12.5761 6.5004 12.5761 6.83253 12.3711 7.03756L8.60641 10.8022C8.27129 11.1369 7.72863 11.1369 7.39352 10.8022L3.62887 7.03756C3.42384 6.83253 3.42384 6.5004 3.62887 6.29537C3.83389 6.09035 4.16603 6.09035 4.37105 6.29537L7.99996 9.92428L11.6289 6.29537Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5.96236 11.6289C5.75734 11.8339 5.75734 12.166 5.96236 12.3711C6.16739 12.5761 6.49953 12.5761 6.70455 12.3711L10.4692 8.60641C10.8039 8.27129 10.8039 7.72863 10.4692 7.39351L6.70455 3.62887C6.49952 3.42384 6.16739 3.42384 5.96236 3.62887C5.75734 3.83389 5.75734 4.16603 5.96236 4.37105L9.59127 7.99996L5.96236 11.6289Z"
        fill="currentColor"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.69891 2.27357C9.31186 1.3608 10.5517 1.22764 11.3727 1.86732L11.5309 2.00599L11.5339 2.00794L13.9772 4.42298L13.9792 4.42494C14.4059 4.8517 14.5371 5.42193 14.4782 5.9308C14.42 6.43249 14.171 6.93184 13.7595 7.24915L13.7526 7.25501L13.7448 7.26087L11.3298 8.98548C11.1639 9.10413 11.0484 9.28174 11.0075 9.48158L10.4782 12.0724L10.4753 12.089L10.4714 12.1046C10.2782 12.8194 9.76642 13.4028 9.10614 13.63C8.42298 13.8649 7.65884 13.691 7.05731 13.0451L5.36395 11.3771L2.37079 14.3712C2.16573 14.5759 1.8335 14.5761 1.6286 14.3712C1.42386 14.1663 1.424 13.834 1.6286 13.629L4.61591 10.6408L3.0202 9.06947C2.43193 8.49821 2.23267 7.72098 2.42841 7.02747C2.62488 6.33222 3.20203 5.77719 4.03485 5.61439L6.51532 5.04212C6.71041 4.99699 6.88227 4.88121 6.99677 4.71693L8.69891 2.27357ZM10.7253 2.69447C10.3542 2.4054 9.817 2.48584 9.56708 2.86341L9.56024 2.87415L7.85809 5.31654C7.59479 5.69446 7.20041 5.96185 6.75165 6.06556L4.27118 6.63783L4.26044 6.63978L4.2497 6.64271C3.7797 6.73015 3.52398 7.01265 3.43915 7.31263C3.36345 7.5807 3.41094 7.90777 3.64227 8.19642L3.7536 8.31751L3.75653 8.32142L7.79462 12.297L7.80438 12.3068L7.81415 12.3175C8.1577 12.6942 8.50017 12.7281 8.76532 12.6369C9.05794 12.5359 9.33935 12.2518 9.4538 11.841L9.97919 9.27064C10.0732 8.81103 10.3377 8.40376 10.7194 8.13099L13.1218 6.41419C13.2772 6.2924 13.4052 6.06827 13.4352 5.8097C13.4645 5.55713 13.396 5.32744 13.239 5.16908L10.7975 2.75697L10.7253 2.69447Z"
        fill="currentColor"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.66724 6.80762C6.95696 6.80788 7.19263 7.04322 7.19263 7.33301V10.6729C7.19256 10.9626 6.95692 11.197 6.66724 11.1973C6.37733 11.1973 6.14192 10.9627 6.14185 10.6729V7.33301C6.14185 7.04306 6.37729 6.80762 6.66724 6.80762Z"
        fill="currentColor"
      />
      <path
        d="M9.33325 6.80762C9.6232 6.80762 9.85864 7.04306 9.85864 7.33301V10.6729C9.85857 10.9627 9.62316 11.1973 9.33325 11.1973C9.04335 11.1973 8.80793 10.9627 8.80786 10.6729V7.33301C8.80786 7.04306 9.0433 6.80762 9.33325 6.80762Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.00024 1.25391C9.66003 1.25407 11.0236 2.52186 11.177 4.1416H13.6663C13.9562 4.1416 14.1917 4.37704 14.1917 4.66699C14.1914 4.95672 13.956 5.19238 13.6663 5.19238H13.1692L12.6995 12.1787C12.6105 13.5045 11.5096 14.5349 10.1809 14.5352H5.8313C4.50407 14.535 3.40273 13.5068 3.31177 12.1826L2.83228 5.19238H2.33325C2.04347 5.19238 1.80813 4.95672 1.80786 4.66699C1.80786 4.37704 2.0433 4.1416 2.33325 4.1416H4.82251C4.976 2.52175 6.34031 1.25391 8.00024 1.25391ZM4.35962 12.1104C4.41275 12.8838 5.05604 13.4842 5.8313 13.4844H10.1809C10.957 13.4841 11.6006 12.8828 11.6526 12.1084L12.1165 5.19238H3.88403L4.35962 12.1104ZM8.00024 2.30469C6.92101 2.30469 6.03114 3.10331 5.88306 4.1416H10.1174C9.96932 3.10342 9.07933 2.30485 8.00024 2.30469Z"
        fill="currentColor"
      />
    </svg>
  );
}

function NewChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 5.29883C8.28995 5.29883 8.52539 5.53427 8.52539 5.82422V7.47461H10.1758C10.4655 7.47487 10.7012 7.71021 10.7012 8C10.7012 8.28979 10.4655 8.52513 10.1758 8.52539H8.52539V10.1748C8.52539 10.4648 8.28995 10.7002 8 10.7002C7.71005 10.7002 7.47461 10.4648 7.47461 10.1748V8.52539H5.8252C5.53525 8.52539 5.2998 8.28995 5.2998 8C5.2998 7.71005 5.53525 7.47461 5.8252 7.47461H7.47461V5.82422C7.47461 5.53427 7.71005 5.29883 8 5.29883Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 1.80762C11.575 1.80762 14.5254 4.55257 14.5254 8C14.5253 9.3817 13.9636 10.3597 13.4502 11.3633L13.8203 13.0381C13.9268 13.5182 13.4887 13.9417 13.0127 13.8184L11.2451 13.3594C10.2407 13.829 9.21523 14.1914 8 14.1914C4.42513 14.1914 1.4748 11.4473 1.47461 8C1.47461 4.55257 4.42502 1.80762 8 1.80762ZM8 2.8584C4.94756 2.8584 2.52539 5.18821 2.52539 8C2.52558 10.8116 4.94768 13.1416 8 13.1416C8.90842 13.1416 9.70752 12.8992 10.5576 12.5215L10.9248 12.3516L11.0332 12.3115C11.1067 12.2912 11.1833 12.2832 11.2598 12.2891L11.374 12.3086L12.6572 12.6406L12.3936 11.4541C12.3606 11.3057 12.3798 11.1502 12.4482 11.0146C13.0198 9.88293 13.4745 9.1334 13.4746 8C13.4746 5.18821 11.0524 2.8584 8 2.8584Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function WorktreeInventory({
  workspaceRoots,
  hostId = "local",
  onOpenThread,
  onNewChatInWorktree,
  onNotify,
}: {
  workspaceRoots?: string[];
  hostId?: string;
  onOpenThread: (threadId: string) => void;
  onNewChatInWorktree?: (worktreePath: string) => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
}) {
  const isLocalHost = hostId === "local";
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [conversations, setConversations] = useState<WorktreeConversation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [chatsFailed, setChatsFailed] = useState(false);
  const [busy, setBusy] = useState(isLocalHost);
  const [collapsedRepos, setCollapsedRepos] = useState<Record<string, boolean>>({});
  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const [confirmBeforeDelete, setConfirmBeforeDelete] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<InventoryRecord | null>(null);
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const [dirtyChanges, setDirtyChanges] = useState(false);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const pending = useRef<AbortController | null>(null);
  const deletionController = useRef<AbortController | null>(null);
  const statusCheckController = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const preferenceSnapshot = useRef<WorktreePreferenceSnapshot | null>(null);
  const latestOnNotify = useRef(onNotify);
  latestOnNotify.current = onNotify;
  const sectionRef = useRef<HTMLElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const deleteComposingRef = useRef(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const activeMoreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreMenuInitialFocus = useRef<"first" | "last">("first");

  const loadPreference = async () => {
    if (!isLocalHost) return;
    try {
      const result = await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_read", { hostId: "local" });
      if (!mounted.current || result?.hostId !== "local") return;
      preferenceSnapshot.current = result;
      setConfirmBeforeDelete(result.preferences.confirmBeforeDelete);
    } catch {
      // Safe fallback remains true when confirmation preference cannot be verified.
    }
  };

  const refresh = async () => {
    if (!isLocalHost || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(null);
    setChatsFailed(false);
    setConversations([]);
    setOpenMenuPath(null);
    try {
      const result = await tauriInvoke<Inventory>("worktree_policy_inventory");
      if (controller.signal.aborted || !mounted.current) return;
      setInventory(result);
      if (!result.records.length) {
        setConversations([]);
        return;
      }
      try {
        const threads = await loadWorktreeConversations(controller.signal);
        if (!controller.signal.aborted && mounted.current) setConversations(threads);
      } catch (err) {
        if (controller.signal.aborted || !mounted.current) return;
        setConversations([]);
        setChatsFailed(true);
        setError(`无法读取关联聊天：${String(err)}`);
      }
    } catch (err) {
      if (!controller.signal.aborted && mounted.current) setError(String(err));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  };

  useEffect(() => {
    mounted.current = true;
    let unlistenReload: (() => void) | null = null;
    if (isLocalHost) {
      void loadPreference();
      void refresh();
    } else {
      setBusy(false);
    }
    const closeMenusOnPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.(".worktree-more-chats")) setOpenMenuPath(null);
    };
    const syncPreferences = (event: Event) => {
      if (!mounted.current || !isLocalHost) return;
      const detail = (event as CustomEvent<WorktreePreferenceSnapshot>).detail;
      if (!detail || detail.hostId !== "local") return;
      preferenceSnapshot.current = detail;
      setConfirmBeforeDelete(detail.preferences.confirmBeforeDelete);
    };
    const handleReloadSignal = () => {
      if (!mounted.current || !isLocalHost || deletionController.current) return;
      void refresh();
    };
    if (typeof document !== "undefined") document.addEventListener("pointerdown", closeMenusOnPointerDown);
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener(WORKTREE_PREFERENCES_EVENT, syncPreferences);
      window.addEventListener(WORKTREE_ROOT_UPDATED_EVENT, handleReloadSignal);
    }
    if (isLocalHost && typeof tauriListen === "function") {
      void Promise.resolve(tauriListen("worktrees-reload-requested", handleReloadSignal))
        .then(unlisten => {
          if (!mounted.current) {
            unlisten?.();
          } else {
            unlistenReload = unlisten;
          }
        })
        .catch(() => {});
    }
    return () => {
      mounted.current = false;
      pending.current?.abort();
      pending.current = null;
      statusCheckController.current?.abort();
      statusCheckController.current = null;
      deletionController.current?.abort();
      deletionController.current = null;
      deleteComposingRef.current = false;
      deleteDialogRef.current?.close();
      unlistenReload?.();
      unlistenReload = null;
      if (typeof document !== "undefined") document.removeEventListener("pointerdown", closeMenusOnPointerDown);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener(WORKTREE_PREFERENCES_EVENT, syncPreferences);
        window.removeEventListener(WORKTREE_ROOT_UPDATED_EVENT, handleReloadSignal);
      }
    };
  }, [hostId]);

  useEffect(() => {
    if (!openMenuPath) return;
    const items = Array.from(moreMenuRef.current?.querySelectorAll?.<HTMLButtonElement>('[role="menuitem"]') ?? []);
    if (!items.length) return;
    const target = moreMenuInitialFocus.current === "last" ? items[items.length - 1] : items[0];
    target?.focus();
  }, [openMenuPath]);

  const nextFocusTarget = (trigger: HTMLButtonElement | null): HTMLElement | null => {
    const root = sectionRef.current;
    if (!root || !trigger) return null;
    const row = trigger.closest<HTMLElement>("[data-worktree-row]");
    if (!row) return null;
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-worktree-row]"));
    const index = rows.indexOf(row);
    return rows[index + 1] ?? rows[index - 1] ?? root.querySelector<HTMLElement>("[data-worktree-inventory-heading]");
  };

  const closeDeleteDialog = (restoreFocus = true) => {
    statusCheckController.current?.abort();
    statusCheckController.current = null;
    deleteComposingRef.current = false;
    deleteDialogRef.current?.close();
    setDeleteTarget(null);
    setDontAskAgain(false);
    setDirtyChanges(false);
    if (restoreFocus) {
      const trigger = deleteTriggerRef.current;
      requestAnimationFrame(() => {
        if (mounted.current && trigger && trigger.isConnected !== false) trigger.focus();
      });
    }
  };

  const disableDeleteConfirmation = async () => {
    try {
      const snapshot =
        preferenceSnapshot.current ??
        (await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_read", { hostId: "local" }));
      if (!mounted.current || snapshot.hostId !== "local") return;
      const next = { ...snapshot.preferences, confirmBeforeDelete: false };
      const written = await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_write", {
        hostId: "local",
        preferences: next,
        expected: snapshot.expected,
      });
      if (!mounted.current) return;
      const readback = await tauriInvoke<WorktreePreferenceSnapshot>("worktree_preferences_read", { hostId: "local" });
      if (!mounted.current) return;
      if (
        written.hostId !== "local" ||
        readback.hostId !== "local" ||
        readback.preferences.confirmBeforeDelete !== false ||
        JSON.stringify(written.expected) !== JSON.stringify(readback.expected)
      ) {
        throw Error("保存后读回不一致");
      }
      preferenceSnapshot.current = readback;
      setConfirmBeforeDelete(false);
      if (typeof window !== "undefined" && typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent(WORKTREE_PREFERENCES_EVENT, { detail: readback }));
      }
    } catch (err) {
      if (mounted.current) {
        setDeleteError(`未能保存工作树删除偏好设置：${String(err)}`);
        latestOnNotify.current?.("未能保存工作树删除偏好设置", "error");
      }
    }
  };

  const executeDelete = async (record: InventoryRecord, focusTargetAfter: HTMLElement | null) => {
    if (!isLocalHost || deletionController.current || deletingPath) return;
    const controller = new AbortController();
    deletionController.current = controller;
    setDeletingPath(record.path);
    setDeleteError(null);
    try {
      await removeWorktreeWithConversations(
        {
          path: record.path,
          gitDir: record.gitDir ?? "",
          isPrimary: false,
          detached: false,
          isCodexManaged: true,
          hasUncommittedChanges: dirtyChanges,
          branch: null,
          head: null,
          ownerThreadId: record.ownerThreadId ?? null,
        },
        controller.signal
      );
      if (!mounted.current || controller.signal.aborted) return;
      await refresh();
      if (mounted.current) {
        requestAnimationFrame(() => {
          if (!mounted.current) return;
          const fallback = sectionRef.current?.querySelector<HTMLElement>("[data-worktree-inventory-heading]") ?? null;
          const target = focusTargetAfter && focusTargetAfter.isConnected ? focusTargetAfter : fallback;
          target?.focus();
        });
      }
    } catch (err) {
      if (mounted.current) {
        const message = String(err);
        if (message.includes("请先取消置顶")) {
          const pinnedMsg = "请先取消置顶此工作树中的聊天，再删除工作树";
          setDeleteError(pinnedMsg);
          latestOnNotify.current?.(pinnedMsg, "error");
        } else {
          setDeleteError(`无法删除工作树：${message}`);
          latestOnNotify.current?.("无法删除工作树", "error");
        }
        await refresh();
      }
    } finally {
      if (deletionController.current === controller) deletionController.current = null;
      if (mounted.current) setDeletingPath(null);
    }
  };

  const handleDeleteClick = (record: InventoryRecord, isPinned: boolean, trigger: HTMLButtonElement | null) => {
    if (!isLocalHost || busy || chatsFailed || isPinned || deletingPath) return;
    setDeleteError(null);
    if (!confirmBeforeDelete) {
      const targetAfter = nextFocusTarget(trigger);
      targetAfter?.focus();
      void executeDelete(record, targetAfter);
      return;
    }
    deleteTriggerRef.current = trigger;
    setDeleteTarget(record);
    setDontAskAgain(false);
    setDirtyChanges(false);
    statusCheckController.current?.abort();
    const controller = new AbortController();
    statusCheckController.current = controller;
    void tauriInvoke<GitStatusInfo>("git_status", { cwd: record.path })
      .then(status => {
        if (!mounted.current || controller.signal.aborted) return;
        const hasChanges = Boolean(status?.entries?.some(entry => entry.staged || entry.unstaged));
        setDirtyChanges(hasChanges);
      })
      .catch(() => {
        // Keep generic warning when status check fails.
      });
    deleteComposingRef.current = false;
    if (!deleteDialogRef.current?.open) deleteDialogRef.current?.showModal();
    cancelDeleteRef.current?.focus();
  };

  const handleConfirmDelete = (event: React.FormEvent) => {
    event.preventDefault();
    if (!deleteTarget || deletingPath) return;
    const record = deleteTarget;
    const shouldPersistDontAsk = dontAskAgain;
    const targetAfter = nextFocusTarget(deleteTriggerRef.current);
    closeDeleteDialog(false);
    if (shouldPersistDontAsk) void disableDeleteConfirmation();
    void executeDelete(record, targetAfter);
  };

  const groups = new Map<
    string,
    { rows: { record: InventoryRecord; chats: WorktreeConversation[]; recency: number }[]; recency: number }
  >();
  for (const record of inventory?.records ?? []) {
    if (workspaceRoots?.some(root => cwdInWorktree(root, record.path))) continue;
    const chats = conversations
      .filter(chat => cwdInWorktree(chat.cwd, record.path))
      .sort((a, b) => b.recency - a.recency || a.id.localeCompare(b.id));
    const recency = chats.reduce((latest, chat) => Math.max(latest, chat.recency), 0);
    const repoKey = record.repoPath?.trim() ?? "";
    const group = groups.get(repoKey) ?? { rows: [], recency: 0 };
    group.rows.push({ record, chats, recency });
    group.recency = Math.max(group.recency, recency);
    groups.set(repoKey, group);
  }
  const sortedGroups = [...groups].sort(
    ([aPath, a], [bPath, b]) =>
      Number(!aPath) - Number(!bPath) ||
      b.recency - a.recency ||
      aPath.localeCompare(bPath)
  );

  return (
    <section
      id="worktree-inventory"
      ref={sectionRef}
      className={`worktree-inventory card-section settings-scroll-container${!isLocalHost ? " is-remote-disabled" : ""}`}
      aria-labelledby="worktree-inventory-title"
      aria-busy={busy}
    >
      <div className="worktree-inventory-header">
        <h2 id="worktree-inventory-title" data-worktree-inventory-heading="true" tabIndex={-1}>
          托管的工作树
        </h2>
        <button
          type="button"
          className="worktree-icon-btn"
          aria-label="刷新"
          title="刷新"
          data-tooltip="刷新"
          disabled={!isLocalHost || busy || !!deletingPath}
          onClick={() => {
            if (!isLocalHost || deletionController.current || deletingPath) return;
            void refresh();
          }}
        >
          {busy ? <SpinnerIcon /> : <RefreshIcon />}
        </button>
      </div>

      {!isLocalHost ? (
        <p className="worktree-inventory-empty">暂不支持管理远程主机工作树</p>
      ) : (
        <>
          {busy && !inventory && (
            <div role="status" className="worktree-loading-inline">
              <SpinnerIcon />
              <span>正在获取工作树详细信息…</span>
            </div>
          )}

          {error && (
            <div role="alert" className="worktree-inventory-error-row">
              <span className="worktree-inventory-error-title">无法加载工作树</span>
              <p className="worktree-inventory-error-desc">{error}</p>
            </div>
          )}

          {deleteError && (
            <div role="alert" className="worktree-inventory-error-row">
              <span className="worktree-inventory-error-title">无法删除工作树</span>
              <p className="worktree-inventory-error-desc">{deleteError}</p>
            </div>
          )}

          {!!inventory?.errors.length && (
            <details className="worktree-inventory-warnings">
              <summary>部分工作树无法读取（{inventory.errors.length}）</summary>
              <ul>
                {inventory.errors.map(({ path, message }, index) => (
                  <li key={index}>{path} · {message}</li>
                ))}
              </ul>
            </details>
          )}

          {!busy && !error && !inventory?.errors.length && !groups.size && (
            <p className="worktree-inventory-empty">尚无工作树</p>
          )}

          {sortedGroups.map(([repoPath, group], groupIndex) => {
            const repoName = repoPath ? baseNameFsPath(repoPath) || repoPath : "未知代码仓库";
            const expanded = !collapsedRepos[repoPath];
            const panelId = `worktree-repo-group-${groupIndex}`;
            const sortedRows = [...group.rows].sort(
              (a, b) => b.recency - a.recency || a.record.path.localeCompare(b.record.path)
            );
            return (
              <div className="worktree-inventory-group" key={repoPath || "unknown"} data-open={expanded ? "true" : "false"}>
                <button
                  type="button"
                  className="worktree-inventory-group-toggle"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() =>
                    setCollapsedRepos(current => ({ ...current, [repoPath]: expanded }))
                  }
                >
                  <strong dir="ltr" title={repoPath || undefined}>{repoName}</strong>
                  <span className="worktree-inventory-group-count">{group.rows.length} 个工作树</span>
                  <span className="worktree-inventory-group-chevron">
                    {expanded ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
                  </span>
                </button>
                {expanded && (
                  <ul id={panelId} className="worktree-inventory-rows">
                    {sortedRows.map(({ record, chats }) => {
                      const [primary, ...otherChats] = chats;
                      const isPinned = chats.some(chat => chat.isPinned);
                      const isDeleting = deletingPath === record.path;
                      const menuOpen = openMenuPath === record.path;
                      const menuLabel = primary
                        ? `另有 ${otherChats.length} 个聊天`
                        : `${otherChats.length} 个关联聊天`;
                      const shortMenuLabel = primary ? `+${otherChats.length}` : `${otherChats.length}`;
                      const deleteDisabled = busy || chatsFailed || isPinned || Boolean(deletingPath);
                      const deleteTooltip = isPinned
                        ? "关联的聊天已置顶，因此无法删除此工作树。"
                        : busy || chatsFailed
                          ? "正在等待关联的聊天加载完成"
                          : "删除工作树";
                      return (
                        <li
                          key={record.path}
                          className="worktree-inventory-row"
                          role="group"
                          aria-busy={busy || undefined}
                          aria-label={record.path}
                          data-worktree-row="true"
                          tabIndex={-1}
                        >
                          <div className="worktree-inventory-row-main">
                            <div className="worktree-inventory-chat">
                              {primary ? (
                                <button
                                  type="button"
                                  className="worktree-chat-link"
                                  title="打开聊天"
                                  onClick={() => onOpenThread(primary.id)}
                                >
                                  <span title={primary.title || "无标题对话"}>{primary.title || "无标题对话"}</span>
                                </button>
                              ) : (
                                <span className="worktree-row-fallback">{formatWorktreeLabel(record.path, repoName)}</span>
                              )}
                              {!!otherChats.length && (
                                <div
                                  className="worktree-more-chats"
                                  onKeyDown={event => {
                                    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                    if (event.key === "Escape" && menuOpen) {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      setOpenMenuPath(null);
                                      activeMoreTriggerRef.current?.focus();
                                    }
                                  }}
                                >
                                  <button
                                    ref={menuOpen ? activeMoreTriggerRef : undefined}
                                    type="button"
                                    className="worktree-more-chats-btn"
                                    aria-label={menuLabel}
                                    title={menuLabel}
                                    aria-haspopup="menu"
                                    aria-expanded={menuOpen}
                                    onClick={() => {
                                      moreMenuInitialFocus.current = "first";
                                      setOpenMenuPath(menuOpen ? null : record.path);
                                    }}
                                    onKeyDown={event => {
                                      if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                      if (!menuOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        moreMenuInitialFocus.current = event.key === "ArrowUp" ? "last" : "first";
                                        setOpenMenuPath(record.path);
                                      }
                                    }}
                                  >
                                    <span className="worktree-more-chats-label-full">{menuLabel}</span>
                                    <span className="worktree-more-chats-label-short" aria-hidden="true">{shortMenuLabel}</span>
                                    <ChevronDownIcon size={14} />
                                  </button>
                                  {menuOpen && (
                                    <div
                                      ref={moreMenuRef}
                                      role="menu"
                                      className="worktree-more-chats-menu"
                                      onKeyDown={event => {
                                        if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                                        if (event.key === "Tab") {
                                          setOpenMenuPath(null);
                                          activeMoreTriggerRef.current?.focus();
                                          return;
                                        }
                                        if (event.key === "Escape") {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          setOpenMenuPath(null);
                                          activeMoreTriggerRef.current?.focus();
                                          return;
                                        }
                                        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        const items = Array.from(event.currentTarget.querySelectorAll?.<HTMLButtonElement>('[role="menuitem"]') ?? []);
                                        if (!items.length) return;
                                        const currentIndex = items.indexOf(event.target as HTMLButtonElement);
                                        const nextIndex = event.key === "Home" ? 0
                                          : event.key === "End" ? items.length - 1
                                          : currentIndex < 0 ? 0
                                          : (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                                        items[nextIndex]?.focus();
                                      }}
                                    >
                                      {otherChats.map(chat => (
                                        <button
                                          key={chat.id}
                                          type="button"
                                          role="menuitem"
                                          tabIndex={-1}
                                          className="worktree-chat-menu-item"
                                          onClick={() => {
                                            setOpenMenuPath(null);
                                            onOpenThread(chat.id);
                                          }}
                                        >
                                          <span>{chat.title || "无标题对话"}</span>
                                          {chat.isPinned && <small>已置顶</small>}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="worktree-inventory-meta">
                              <code dir="ltr" title={record.path}>
                                {record.path}
                              </code>
                              {isPinned && (
                                <>
                                  <span
                                    className="worktree-pin-indicator"
                                    aria-hidden="true"
                                    title="关联的聊天已置顶，因此无法删除此工作树。"
                                  >
                                    <PinIcon />
                                  </span>
                                  <span className="sr-only">关联的聊天已置顶，因此无法删除此工作树。</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="worktree-inventory-actions">
                            {onNewChatInWorktree && (
                              <button
                                type="button"
                                className="worktree-icon-btn"
                                aria-label="在此工作树中新建聊天"
                                title="在此工作树中新建聊天"
                                data-tooltip="在此工作树中新建聊天"
                                disabled={busy || !!deletingPath}
                                onClick={() => onNewChatInWorktree(record.path)}
                              >
                                <NewChatIcon />
                              </button>
                            )}
                            <button
                              type="button"
                              className={`worktree-icon-btn worktree-delete-btn${deleteDisabled ? " is-disabled-muted" : ""}`}
                              aria-label="删除"
                              title={deleteTooltip}
                              data-tooltip={deleteTooltip}
                              aria-haspopup={confirmBeforeDelete ? "dialog" : undefined}
                              aria-expanded={confirmBeforeDelete ? deleteTarget?.path === record.path : undefined}
                              aria-disabled={deleteDisabled || undefined}
                              onClick={event => handleDeleteClick(record, isPinned, event.currentTarget)}
                            >
                              {isDeleting ? <SpinnerIcon /> : <TrashIcon />}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </>
      )}

      <dialog
        ref={deleteDialogRef}
        className="codex-modal-dialog worktree-delete-dialog"
        aria-labelledby="worktree-delete-title"
        aria-describedby="worktree-delete-description"
        onCompositionStart={() => { deleteComposingRef.current = true; }}
        onCompositionEnd={() => { deleteComposingRef.current = false; }}
        onCancel={event => {
          event.preventDefault();
          const native = event.nativeEvent as { isComposing?: boolean; keyCode?: number } | undefined;
          if (deleteComposingRef.current || native?.isComposing || native?.keyCode === 229 || (event as unknown as { keyCode?: number }).keyCode === 229) return;
          closeDeleteDialog(true);
        }}
        onMouseDown={event => {
          if (event.target !== event.currentTarget || deleteComposingRef.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
            closeDeleteDialog(true);
          }
        }}
        onKeyDown={event => {
          if ((deleteComposingRef.current || event.nativeEvent?.isComposing || event.keyCode === 229) && (event.key === "Enter" || event.key === "Escape")) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <form onSubmit={handleConfirmDelete}>
          <h3 id="worktree-delete-title">要删除此工作树吗？</h3>
          <div id="worktree-delete-description" className="worktree-delete-body">
            <span aria-live="polite">
              {dirtyChanges
                ? "此工作树中有尚未提交的更改，删除后可能会丢失。删除工作树会移除其中的文件，并归档以其作为工作空间的聊天。"
                : "此操作将删除工作树中的文件，并归档以该工作树为工作空间的聊天。未提交的更改可能会丢失。"}
            </span>
            {deleteTarget && (
              <code className="worktree-delete-path" dir="ltr">
                {deleteTarget.path}
              </code>
            )}
          </div>
          <label className="worktree-delete-checkbox" htmlFor="worktree-delete-dont-ask-again">
            <input
              id="worktree-delete-dont-ask-again"
              type="checkbox"
              checked={dontAskAgain}
              onChange={event => setDontAskAgain(event.target.checked)}
            />
            <span>不再询问</span>
          </label>
          <div className="worktree-disable-actions">
            <button
              ref={cancelDeleteRef}
              type="button"
              className="worktree-dialog-btn is-secondary"
              onClick={() => closeDeleteDialog(true)}
            >
              取消
            </button>
            <button type="submit" className="worktree-dialog-btn is-danger" disabled={busy || !!deletingPath}>
              删除工作树
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
