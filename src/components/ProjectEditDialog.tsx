import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { baseNameFsPath, getMetadata } from "../fsClient";
import type { Project, ProjectPatch } from "../projects";
import type { ProjectAppearance } from "../types";
import {
  CheckIcon,
  ChevronDownIcon,
  FolderIcon,
  FolderPlusIcon,
  PlusIcon,
  XmarkMdIcon,
} from "./Icons";
import { ProjectAppearancePicker } from "./ProjectAppearancePicker";

export interface ProjectEditDialogProps {
  mode?: "create" | "edit";
  project?: Project;
  initialAppearance?: ProjectAppearance | null;
  onAppearanceChange?: (appearance: ProjectAppearance | null) => void | Promise<void>;
  connectedRemoteHostsCount?: number;
  onSave: (patch: ProjectPatch) => Promise<void>;
  onRemove?: () => void;
  onClose: () => void;
}

export function ProjectEditDialog({
  mode,
  project,
  initialAppearance = null,
  onAppearanceChange,
  connectedRemoteHostsCount = 0,
  onSave,
  onRemove,
  onClose,
}: ProjectEditDialogProps) {
  const isEdit = mode ? mode === "edit" : Boolean(project);
  const [name, setName] = useState(project?.name ?? "");
  const [roots, setRoots] = useState(() => project?.roots.map(root => root.path) ?? []);
  const [draftAppearance, setDraftAppearance] = useState<ProjectAppearance | null>(initialAppearance ?? null);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sourcesRef = useRef<HTMLDivElement>(null);
  const deviceMenuRef = useRef<HTMLDivElement>(null);
  const appearanceDirty = useRef(false);
  const pending = useRef(false);
  const composing = useRef(false);
  const mounted = useRef(false);

  function appendRoots(paths: string[]) {
    if (!paths.length) return;
    setError(null);
    setRoots(previous => {
      const seen = new Set<string>();
      return [...previous, ...paths].filter(path => {
        const key = path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });
    if (!isEdit) {
      const firstLabel = baseNameFsPath(paths[0]) || "";
      if (firstLabel) {
        setName(previous => (previous.trim() ? previous : firstLabel));
      }
    }
  }

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement as HTMLElement | null;
    mounted.current = true;
    dialog?.showModal();
    return () => {
      mounted.current = false;
      dialog?.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!deviceMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (deviceMenuRef.current && target && !deviceMenuRef.current.contains(target)) {
        setDeviceMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [deviceMenuOpen]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      const stop = await getCurrentWebview().onDragDropEvent(async ({ payload }) => {
        if (disposed || pending.current) return;
        if (payload.type === "leave") {
          setDragOver(false);
          return;
        }
        const rect = sourcesRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = payload.position.x / window.devicePixelRatio;
        const y = payload.position.y / window.devicePixelRatio;
        const inside = x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
        if (payload.type === "enter" || payload.type === "over") {
          setDragOver(inside);
          return;
        }
        if (payload.type !== "drop") return;
        setDragOver(false);
        if (!inside) return;
        const folders = await Promise.all(payload.paths.map(async path => {
          try { return (await getMetadata(path)).isDirectory ? path : null; }
          catch { return null; }
        }));
        if (!disposed && !pending.current) appendRoots(folders.filter((path): path is string => path !== null));
      });
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => {});
    return () => { disposed = true; unlisten?.(); };
  }, []);

  const missingRoots = roots.length === 0 && (!isEdit || (project?.roots.length ?? 0) > 0);
  const dismiss = () => { if (!pending.current && !composing.current) onClose(); };

  const run = async (operation: () => Promise<boolean>, message: string) => {
    if (pending.current || composing.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      if (await operation() && mounted.current) onClose();
    } catch (reason) {
      if (mounted.current) setError(`${message}：${String(reason)}`);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const handleAppearanceSelect = (next: ProjectAppearance | null) => {
    if (pending.current) return;
    setDraftAppearance(next);
    appearanceDirty.current = true;
    if (!isEdit) {
      void onAppearanceChange?.(next);
    }
  };

  const pickFolders = () => {
    void run(async () => {
      const paths = await tauriInvoke<string[]>("pick_project_source_folders");
      if (mounted.current && Array.isArray(paths)) appendRoots(paths.filter(Boolean));
      return false;
    }, "选择文件夹失败");
  };

  return (
    <dialog
      ref={dialogRef}
      className="project-edit-dialog"
      aria-labelledby="project-edit-title"
      onCancel={event => {
        event.preventDefault();
        event.stopPropagation();
        if (deviceMenuOpen) {
          setDeviceMenuOpen(false);
          return;
        }
        dismiss();
      }}
      onKeyDown={event => {
        event.stopPropagation();
        const isIme = composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229;
        if (isIme && (event.key === "Escape" || event.key === "Enter")) {
          event.preventDefault();
          return;
        }
        if (event.key === "Escape") {
          if (deviceMenuOpen) {
            event.preventDefault();
            setDeviceMenuOpen(false);
          } else if (pending.current) {
            event.preventDefault();
          }
        }
      }}
      onMouseDown={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
          dismiss();
        }
      }}
    >
      <form
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; }}
        onSubmit={event => {
          event.preventDefault();
          if (composing.current) return;
          const trimmed = name.trim();
          if (!trimmed) {
            setError("请输入项目名称");
            return;
          }
          if (missingRoots) {
            setError(isEdit ? "请至少保留一个源文件夹后再保存项目" : "请至少添加一个源文件夹后再创建项目");
            return;
          }
          const patch: ProjectPatch = {};
          if (!isEdit || !project || trimmed !== project.name) patch.name = trimmed;
          if (
            !isEdit ||
            !project ||
            roots.length !== project.roots.length ||
            roots.some((path, index) => path !== project.roots[index]?.path)
          ) {
            patch.roots = roots.map(path => ({ path }));
          }
          void run(async () => {
            if (patch.name !== undefined || patch.roots !== undefined) {
              await onSave(patch);
            }
            if (isEdit && appearanceDirty.current && onAppearanceChange) {
              await onAppearanceChange(draftAppearance);
            }
            return true;
          }, isEdit ? "项目保存失败" : "创建项目失败");
        }}
      >
        <div className="project-edit-header">
          <h2 id="project-edit-title">{isEdit ? "编辑项目" : "创建项目"}</h2>
          <button
            type="button"
            className="project-edit-close-btn"
            aria-label="关闭对话框"
            disabled={busy}
            onClick={dismiss}
          >
            <XmarkMdIcon size={16} />
          </button>
        </div>

        <fieldset disabled={busy}>
          <div className="project-edit-name-field">
            <label htmlFor="project-edit-name-input" className="sr-only">名称</label>
            <div className="project-edit-name-segmented">
              <ProjectAppearancePicker
                projectName={name.trim() || project?.name || "项目"}
                appearance={draftAppearance}
                variant="inputSegment"
                disabled={busy}
                onChange={handleAppearanceSelect}
              />
              <input
                id="project-edit-name-input"
                type="text"
                placeholder="项目名称"
                aria-label="项目名称"
                autoFocus
                value={name}
                onChange={event => setName(event.target.value)}
              />
            </div>
          </div>

          <div ref={sourcesRef} className="project-edit-sources" aria-label="源文件夹" role="group">
            <div className="project-edit-sources-header">
              <span className="project-edit-sources-label">源文件夹</span>
              {!isEdit && (
                <div ref={deviceMenuRef} className="project-edit-device-wrap">
                  <button
                    type="button"
                    className="project-edit-device-btn"
                    aria-label="选择设备"
                    aria-haspopup="menu"
                    aria-expanded={deviceMenuOpen}
                    disabled={busy}
                    onClick={() => setDeviceMenuOpen(previous => !previous)}
                  >
                    <span>此电脑</span>
                    <ChevronDownIcon size={12} />
                  </button>
                  {deviceMenuOpen && (
                    <div className="project-edit-device-menu" role="menu" aria-label="项目所在设备">
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={true}
                        className="project-edit-device-item is-selected"
                        onClick={() => setDeviceMenuOpen(false)}
                      >
                        <span>此电脑</span>
                        <CheckIcon size={14} />
                      </button>
                      <div className="project-edit-device-divider" role="separator" />
                      <div className="project-edit-device-section">远程设备</div>
                      <button
                        type="button"
                        role="menuitem"
                        className="project-edit-device-item is-disabled"
                        disabled
                        aria-disabled="true"
                      >
                        <span>{connectedRemoteHostsCount > 0 ? "远程主机目录选择暂不可用" : "未连接任何远程主机"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className={`project-edit-folders ${dragOver ? "is-drag-over" : ""}`}>
              {roots.length === 0 ? (
                <button
                  type="button"
                  className="project-edit-folders-empty"
                  aria-label="选择源文件夹"
                  disabled={busy}
                  onClick={pickFolders}
                >
                  <FolderPlusIcon size={20} />
                  <span>添加 Codex 可读取和编辑的文件夹</span>
                </button>
              ) : (
                <>
                  {roots.map((path, index) => {
                    const label = baseNameFsPath(path) || path;
                    const showPrimaryBadge = roots.length > 1 && index === 0;
                    return (
                      <div className="project-edit-folder" key={path}>
                        <FolderIcon size={16} />
                        <span className="project-edit-folder-name" title={path}>{label}</span>
                        {showPrimaryBadge && (
                          <span
                            className="project-edit-primary-badge"
                            title="Codex 会在主文件夹中查找 AGENTS.md、config.toml 和技能文件"
                          >
                            主要
                          </span>
                        )}
                        {index > 0 && (
                          <button
                            type="button"
                            className="project-edit-make-primary-btn"
                            aria-label={`将 ${label} 设为主要`}
                            onClick={() => setRoots(previous => [path, ...previous.filter(root => root !== path)])}
                          >
                            设为主要
                          </button>
                        )}
                        <button
                          type="button"
                          className="project-edit-folder-remove-btn"
                          aria-label={`移除 ${label}`}
                          onClick={() => setRoots(previous => previous.filter(root => root !== path))}
                        >
                          <XmarkMdIcon size={16} />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="project-edit-add-folder-row"
                    disabled={busy}
                    onClick={pickFolders}
                  >
                    <PlusIcon size={16} />
                    <span>添加文件夹</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </fieldset>

        {error && <p className="project-edit-error" role="alert">{error}</p>}

        <footer className={isEdit && onRemove ? "has-leading-action" : ""}>
          {isEdit && onRemove && (
            <button
              type="button"
              className="project-dialog-btn project-dialog-btn-danger-soft project-edit-remove"
              disabled={busy}
              onClick={onRemove}
            >
              移除本地项目
            </button>
          )}
          <div className="project-edit-footer-actions">
            <button
              type="button"
              className="project-dialog-btn project-dialog-btn-ghost"
              disabled={busy}
              onClick={dismiss}
            >
              取消
            </button>
            <button
              type="submit"
              className="project-dialog-btn project-dialog-btn-primary"
              disabled={busy || !name.trim() || missingRoots}
            >
              {isEdit ? (busy ? "保存中…" : "保存") : (busy ? "创建中…" : "创建项目")}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}

function ProjectConfirmDialog({ title, description, confirmLabel, pendingLabel, failure, onConfirm, onClose, fallbackRef }: {
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  failure: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  fallbackRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog?.close();
      (trigger?.isConnected ? trigger : fallbackRef?.current)?.focus({ preventScroll: true });
    };
  }, [fallbackRef]);
  const dismiss = () => { if (!pending.current) onClose(); };
  return (
    <dialog
      ref={dialogRef}
      className="project-edit-dialog project-remove-dialog"
      aria-labelledby="project-confirm-title"
      aria-describedby="project-confirm-description"
      aria-busy={busy}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); dismiss(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();
      }}
      onMouseDown={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
      }}
    >
      <form
        onSubmit={async event => {
          event.preventDefault();
          if (pending.current) return;
          pending.current = true;
          setBusy(true);
          setError(false);
          try {
            await onConfirm();
          } catch {
            setError(true);
          } finally {
            pending.current = false;
            setBusy(false);
          }
        }}
      >
        <div className="project-edit-header">
          <h2 id="project-confirm-title">{title}</h2>
          <button
            type="button"
            className="project-edit-close-btn"
            aria-label="关闭对话框"
            disabled={busy}
            onClick={dismiss}
          >
            <XmarkMdIcon size={16} />
          </button>
        </div>
        <p id="project-confirm-description">{description}</p>
        {error && <p role="alert" className="project-edit-error">{failure}</p>}
        <footer>
          <div className="project-edit-footer-actions">
            <button
              ref={cancelRef}
              type="button"
              className="project-dialog-btn project-dialog-btn-ghost"
              disabled={busy}
              onClick={dismiss}
            >
              取消
            </button>
            <button
              type="submit"
              className="project-dialog-btn project-dialog-btn-danger-soft project-edit-remove"
              disabled={busy}
            >
              {busy ? pendingLabel : confirmLabel}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}

export function ProjectRemoveDialog({ name, onRemove, onClose, fallbackRef }: {
  name: string;
  onRemove: () => Promise<void>;
  onClose: () => void;
  fallbackRef: React.RefObject<HTMLInputElement | null>;
}) {
  return <ProjectConfirmDialog title={`移除 ${name}？`}
    description="这只会从应用中移除该项目。你电脑上的文件和现有聊天不会被删除。"
    confirmLabel="移除项目" pendingLabel="移除中…" failure={`未成功移除 ${name}`}
    onConfirm={onRemove} onClose={onClose} fallbackRef={fallbackRef} />;
}

export function ProjectArchiveDialog({ onArchive, onClose, fallbackRef }: {
  onArchive: () => Promise<void>;
  onClose: () => void;
  fallbackRef: React.RefObject<HTMLInputElement | null>;
}) {
  return <ProjectConfirmDialog title="停止并归档此聊天？"
    description="归档会停止所有正在进行的工作。你可以稍后在设置中恢复该聊天。"
    confirmLabel="停止并归档" pendingLabel="归档中…" failure="聊天归档未成功"
    onConfirm={onArchive} onClose={onClose} fallbackRef={fallbackRef} />;
}

export function ProjectBulkArchiveDialog({ count, projectName, hasRunning, onArchive, onClose, fallbackRef }: {
  count: number;
  projectName: string;
  hasRunning: boolean;
  onArchive: () => Promise<void>;
  onClose: () => void;
  fallbackRef: React.RefObject<HTMLInputElement | null>;
}) {
  const description = hasRunning
    ? "归档会停止所有正在进行的工作。你稍后可以在设置中恢复这些聊天。"
    : `这会将 ${projectName} 中的聊天归档。之后你可以在已归档的聊天中找到它们。`;
  return <ProjectConfirmDialog title={`${hasRunning ? "停止并归档" : "归档"} ${count} 个聊天？`}
    description={`${description} 关联计划任务的聊天会保留。`}
    confirmLabel={hasRunning ? "停止并归档" : "全部归档"} pendingLabel="正在归档…" failure={`未成功归档 ${projectName} 中的已开启聊天`}
    onConfirm={onArchive} onClose={onClose} fallbackRef={fallbackRef} />;
}

export function ActivityArchiveDialog({ count, hasRunning, onArchive, onClose }: {
  count: number;
  hasRunning: boolean;
  onArchive: () => Promise<void>;
  onClose: () => void;
}) {
  return <ProjectConfirmDialog title={hasRunning ? `停止并归档 ${count} 个聊天？` : `要归档 ${count} 个优先聊天吗？`}
    description={hasRunning ? "归档会停止所有正在进行的工作。你可以稍后在设置中恢复已归档的聊天。" : "最近的聊天不会被归档"}
    confirmLabel={hasRunning ? "停止并归档" : "归档"} pendingLabel="正在归档…" failure="未能开始归档，请重试"
    onConfirm={onArchive} onClose={onClose} />;
}
