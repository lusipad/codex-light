import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  ProfilePinItem,
  ProfilePinKind,
  ProfilePinOption,
  ProfilePinSaveEntry,
} from "../accountProfile";

export interface ProfileShowcaseEditorProps {
  open: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  conflict: boolean;
  pins: readonly ProfilePinItem[];
  maxPins: number;
  options: Record<ProfilePinKind, ProfilePinOption[]>;
  nextCursor: Record<ProfilePinKind, string | null>;
  loadingMore: Record<ProfilePinKind, boolean>;
  onReload: () => void;
  onLoadMore: (kind: ProfilePinKind) => void;
  onSave: (entries: readonly ProfilePinSaveEntry[]) => Promise<boolean>;
  onClose: () => void;
}

type ShowcaseFilter = "all" | ProfilePinKind;

export function ProfileShowcaseEditor({
  open,
  loading,
  saving,
  error,
  conflict,
  pins,
  maxPins,
  options,
  nextCursor,
  loadingMore,
  onReload,
  onLoadMore,
  onSave,
  onClose,
}: ProfileShowcaseEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ShowcaseFilter>("all");
  const [confirmStep, setConfirmStep] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  const pinSignature = pins.map(item => item.pinId).join("|");
  useEffect(() => {
    if (!open) return;
    setSelectedIds(pins.map(item => item.pinId));
    setSearch("");
    setFilter("all");
    setConfirmStep(false);
    setDragIndex(null);
  }, [open, pinSignature]);

  const initiallyPinnedSet = useMemo(() => new Set(pins.map(item => item.pinId)), [pins]);

  const optionByPinId = useMemo(() => {
    const map = new Map<string, ProfilePinOption>();
    for (const opt of [...options.site, ...options.skill]) {
      if (!map.has(opt.pin.pinId)) map.set(opt.pin.pinId, opt);
    }
    for (const pin of pins) {
      if (!map.has(pin.pinId)) {
        map.set(pin.pinId, {
          pin,
          eligibility: "eligible",
          sharingAudience: null,
          requiredSharingAudience: null,
        });
      }
    }
    return map;
  }, [options, pins]);

  const allOptions = useMemo(() => [...optionByPinId.values()], [optionByPinId]);

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allOptions.filter(opt => {
      if (filter !== "all" && opt.pin.kind !== filter) return false;
      if (!query) return true;
      return (
        opt.pin.title.toLowerCase().includes(query)
        || (opt.pin.description ?? "").toLowerCase().includes(query)
        || (opt.pin.openUrl ?? "").toLowerCase().includes(query)
      );
    });
  }, [allOptions, filter, search]);

  const selectedOptions = useMemo(
    () => selectedIds.map(id => optionByPinId.get(id)).filter((item): item is ProfilePinOption => Boolean(item)),
    [selectedIds, optionByPinId],
  );

  const itemsRequiringPublish = useMemo(
    () => selectedOptions.filter(
      opt => !initiallyPinnedSet.has(opt.pin.pinId) && opt.eligibility === "requires_sharing",
    ),
    [selectedOptions, initiallyPinnedSet],
  );

  if (!open) return null;

  const toggleSelect = (pinId: string) => {
    if (saving) return;
    setSelectedIds(prev => {
      if (prev.includes(pinId)) return prev.filter(id => id !== pinId);
      if (prev.length >= maxPins) return prev;
      return [...prev, pinId];
    });
  };

  const moveSelected = (fromIndex: number, toIndex: number) => {
    if (saving || fromIndex === toIndex || toIndex < 0 || toIndex >= selectedIds.length) return;
    setSelectedIds(prev => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleSelectedKeyDown = (index: number, event: React.KeyboardEvent<HTMLLIElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveSelected(index, index - 1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      moveSelected(index, index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveSelected(index, 0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveSelected(index, selectedIds.length - 1);
    }
  };

  const buildSaveEntries = (): ProfilePinSaveEntry[] =>
    selectedOptions.map(opt => {
      const needsSharing = !initiallyPinnedSet.has(opt.pin.pinId) && opt.eligibility === "requires_sharing";
      const sharingTarget = needsSharing
        ? (opt.requiredSharingAudience === "workspace" ? "workspace" : "public")
        : undefined;
      return {
        kind: opt.pin.kind,
        artifactId: opt.pin.artifactId,
        id: opt.pin.pinId,
        ...(sharingTarget ? { sharingTarget } : {}),
      };
    });

  const handlePrimaryAction = async () => {
    if (saving) return;
    if (!confirmStep && itemsRequiringPublish.length > 0) {
      setConfirmStep(true);
      return;
    }
    await onSave(buildSaveEntries());
  };

  const limitReached = selectedIds.length >= maxPins;
  const emptyListText = filter === "site"
    ? "暂无可展示的网站"
    : filter === "skill"
      ? "暂无可展示的技能"
      : "展示区暂无内容";

  return (
    <dialog
      ref={dialogRef}
      className="codex-modal-dialog profile-showcase-dialog"
      aria-labelledby="profile-showcase-editor-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
          event.preventDefault();
          event.stopPropagation?.();
        }
      }}
    >
      <div className="profile-modal-header">
        <h3 id="profile-showcase-editor-title">编辑展示内容</h3>
        <p className="profile-modal-subtitle">
          {confirmStep
            ? "以下项目当前为私密状态，保存到精选作品时将一并公开发布。"
            : `最多可选择 ${maxPins} 个站点和技能。拖动可调整顺序。`}
        </p>
      </div>

      {error && (
        <div role="alert" className="profile-modal-error-row">
          <span>{error}</span>
          {conflict && (
            <button type="button" className="secondary-btn" disabled={loading || saving} onClick={onReload}>
              重新加载
            </button>
          )}
        </div>
      )}

      {confirmStep ? (
        <div className="profile-showcase-confirm-body">
          <ul className="profile-showcase-confirm-list">
            {itemsRequiringPublish.map(opt => (
              <li key={opt.pin.pinId} className="profile-showcase-confirm-item">
                <span className="profile-showcase-kind-tag">{opt.pin.kind === "site" ? "网站" : "技能"}</span>
                <span className="profile-showcase-item-title">{opt.pin.title}</span>
                <span className="profile-showcase-audience-tag">
                  {opt.requiredSharingAudience === "workspace" ? "共享给工作空间" : "公开共享"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="profile-showcase-controls">
            <input
              type="search"
              className="profile-showcase-search"
              placeholder="搜索站点和技能"
              aria-label="搜索站点和技能"
              value={search}
              disabled={saving}
              onChange={event => setSearch(event.target.value)}
            />
            <div className="profile-segmented-pills" role="group" aria-label="按类型筛选展示内容">
              {(
                [
                  { id: "all", label: "全部" },
                  { id: "site", label: "网站" },
                  { id: "skill", label: "技能" },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className={`profile-segmented-pill ${filter === tab.id ? "is-active" : ""}`}
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="profile-showcase-selected-section">
            <div className="profile-showcase-subheading">
              <span>已选展示内容</span>
              <span>{selectedIds.length}/{maxPins}</span>
            </div>
            {selectedOptions.length === 0 ? (
              <p className="profile-showcase-empty-hint">尚未选择任何展示项目</p>
            ) : (
              <ol className="profile-showcase-selected-list">
                {selectedOptions.map((opt, index) => (
                  <li
                    key={opt.pin.pinId}
                    className={`profile-showcase-selected-item ${dragIndex === index ? "is-dragging" : ""}`}
                    draggable={!saving}
                    tabIndex={0}
                    onKeyDown={event => handleSelectedKeyDown(index, event)}
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={event => {
                      event.preventDefault();
                    }}
                    onDrop={event => {
                      event.preventDefault();
                      if (dragIndex !== null) moveSelected(dragIndex, index);
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                  >
                    <span className="profile-showcase-order-num">{index + 1}</span>
                    <span className="profile-showcase-kind-tag">{opt.pin.kind === "site" ? "网站" : "技能"}</span>
                    <span className="profile-showcase-item-title">{opt.pin.title}</span>
                    <div className="profile-showcase-reorder-actions">
                      <button
                        type="button"
                        className="secondary-btn profile-icon-mini-btn"
                        aria-label={`上移 ${opt.pin.title}`}
                        disabled={saving || index === 0}
                        onClick={() => moveSelected(index, index - 1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="secondary-btn profile-icon-mini-btn"
                        aria-label={`下移 ${opt.pin.title}`}
                        disabled={saving || index === selectedOptions.length - 1}
                        onClick={() => moveSelected(index, index + 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="secondary-btn profile-icon-mini-btn"
                        aria-label={`移除 ${opt.pin.title}`}
                        disabled={saving}
                        onClick={() => toggleSelect(opt.pin.pinId)}
                      >
                        ×
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="profile-showcase-options-section">
            <div className="profile-showcase-subheading">
              <span>可选内容</span>
              {loading && <span>加载中…</span>}
            </div>
            {filteredOptions.length === 0 && !loading ? (
              <p className="profile-showcase-empty-hint">{emptyListText}</p>
            ) : (
              <ul className="profile-showcase-options-list">
                {filteredOptions.map(opt => {
                  const selected = selectedIds.includes(opt.pin.pinId);
                  const ineligible = opt.eligibility === "ineligible" && !selected;
                  const disabled = saving || ineligible || (!selected && limitReached);
                  return (
                    <li key={opt.pin.pinId} className="profile-showcase-option-row">
                      <label className={`profile-showcase-option-label ${disabled ? "is-disabled" : ""}`}>
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={disabled}
                          onChange={() => toggleSelect(opt.pin.pinId)}
                        />
                        <span className="profile-showcase-kind-tag">{opt.pin.kind === "site" ? "网站" : "技能"}</span>
                        <span className="profile-showcase-option-copy">
                          <span className="profile-showcase-item-title">{opt.pin.title}</span>
                          {opt.pin.description && (
                            <span className="profile-showcase-item-desc">{opt.pin.description}</span>
                          )}
                        </span>
                        {opt.eligibility === "requires_sharing" && !initiallyPinnedSet.has(opt.pin.pinId) && (
                          <span className="profile-showcase-audience-tag">需共享</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="profile-showcase-loadmore-row">
              {(filter === "all" || filter === "site") && nextCursor.site && (
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={loadingMore.site || saving}
                  onClick={() => onLoadMore("site")}
                >
                  {loadingMore.site ? "加载网站中…" : "加载更多网站"}
                </button>
              )}
              {(filter === "all" || filter === "skill") && nextCursor.skill && (
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={loadingMore.skill || saving}
                  onClick={() => onLoadMore("skill")}
                >
                  {loadingMore.skill ? "加载技能中…" : "加载更多技能"}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      <div className="public-profile-edit-actions">
        {confirmStep ? (
          <button type="button" className="secondary-btn" disabled={saving} onClick={() => setConfirmStep(false)}>
            返回
          </button>
        ) : (
          <button type="button" className="secondary-btn" disabled={saving} onClick={onClose}>
            取消
          </button>
        )}
        <button
          type="button"
          className="primary-btn"
          disabled={saving || loading}
          onClick={() => void handlePrimaryAction()}
        >
          {saving
            ? "正在保存…"
            : confirmStep
              ? "发布并保存"
              : itemsRequiringPublish.length > 0
                ? "继续"
                : "保存"}
        </button>
      </div>
    </dialog>
  );
}
