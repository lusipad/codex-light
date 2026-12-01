import React, { useEffect, useRef, useState } from "react";
import type { PetPreferencesState } from "../petPreferences";
import { isTauriRuntime, tauriInvoke } from "../bridge";
import { PET_SPECIES_LIST } from "../types";
import { GeneralPreferenceSelect } from "./GeneralPreferenceSelect";
import { PetSprite } from "./PetSprite";
import { BuiltInPetAvatar, isBuiltInPetSpecies } from "./BuiltInPetAvatar";
import "./SettingsGeneralRows.css";
import "./PetsSettings.css";

// Official 26.1120.6357.0 RVZl arrows-clockwise-rotate-lg-light-16
function RefreshIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

// Official 26.1120.6357.0 V4iM arrow-up-right-lg-light-16
function OpenFolderIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M11.9489 3.47949C12.0996 3.46465 12.2552 3.51279 12.3707 3.62793C12.4862 3.74328 12.5337 3.89898 12.5192 4.0498C12.5205 4.06633 12.525 4.08275 12.525 4.09961V10.667C12.5249 10.9565 12.2901 11.191 12.0006 11.1914C11.7108 11.1914 11.4754 10.9568 11.4752 10.667V5.2666L4.37172 12.376C4.16672 12.5807 3.83352 12.5808 3.62855 12.376C3.42373 12.1711 3.42384 11.8388 3.62855 11.6338L10.733 4.52539H5.33363C5.04368 4.52539 4.80824 4.28995 4.80824 4C4.80824 3.71005 5.04368 3.47461 5.33363 3.47461H11.9C11.9165 3.47462 11.9327 3.47822 11.9489 3.47949Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Official 26.1120.6357.0 FyDI spinner-24
function SpinnerIcon() {
  return (
    <svg className="pets-spinner" width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        opacity={0.3}
        d="M18 12C18 8.68629 15.3137 6 12 6C8.68629 6 6 8.68629 6 12C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12ZM20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12C4 7.58172 7.58172 4 12 4C16.4183 4 20 7.58172 20 12Z"
        fill="currentColor"
      />
      <path
        d="M12 4C16.4183 4 20 7.58172 20 12C20 16.4183 16.4183 20 12 20C7.58172 20 4 16.4183 4 12H6C6 15.3137 8.68629 18 12 18C15.3137 18 18 15.3137 18 12C18 8.68629 15.3137 6 12 6V4Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.64645 3.64645C3.84171 3.45118 4.15829 3.45118 4.35355 3.64645L8 7.29289L11.6464 3.64645C11.8417 3.45118 12.1583 3.45118 12.3536 3.64645C12.5488 3.84171 12.5488 4.15829 12.3536 4.35355L8.70711 8L12.3536 11.6464C12.5488 11.8417 12.5488 12.1583 12.3536 12.3536C12.1583 12.5488 11.8417 12.5488 11.6464 12.3536L8 8.70711L4.35355 12.3536C4.15829 12.5488 3.84171 12.5488 3.64645 12.3536C3.45118 12.1583 3.45118 11.8417 3.64645 11.6464L7.29289 8L3.64645 4.35355C3.45118 4.15829 3.45118 3.84171 3.64645 3.64645Z"
        fill="currentColor"
      />
    </svg>
  );
}

const VISIBILITY_OPTIONS = [
  { value: "always-visible", label: "始终可见", description: "在桌面上始终显示迷你界面" },
  { value: "on-demand", label: "按需显示", description: "通过菜单显示，点击其他位置时隐藏。" },
];

const BUILT_IN_DESCRIPTIONS: Record<string, string> = {
  codex: "轻量级 Codex 小伙伴",
  rocky: "像素岩灵伙伴",
};

export function PetsSettings({
  state,
  visible,
  desktopWindowVisible,
  onSetVisible,
}: {
  state: PetPreferencesState;
  visible: boolean;
  desktopWindowVisible?: boolean;
  onSetVisible: (visible: boolean) => void;
}) {
  const { preferences, pets, ready, busy, error, save, load } = state;
  const [folderError, setFolderError] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const mountedRef = useRef(true);
  const folderGeneration = useRef(0);
  const customizeDialogRef = useRef<HTMLDialogElement>(null);
  const customizeTriggerRef = useRef<HTMLButtonElement>(null);
  const customizeCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      folderGeneration.current++;
    };
  }, []);

  const [sizeDraft, setSizeDraft] = useState(preferences.petSize);
  useEffect(() => {
    setSizeDraft(preferences.petSize);
  }, [preferences.petSize, ready]);

  useEffect(() => {
    const dialog = customizeDialogRef.current;
    if (!dialog) return;
    if (customizeOpen) {
      if (!dialog.open && typeof dialog.showModal === "function") dialog.showModal();
      customizeCloseRef.current?.focus();
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, [customizeOpen]);

  const closeCustomize = (restoreFocus: boolean) => {
    setCustomizeOpen(false);
    if (restoreFocus) {
      const focusTrigger = () => customizeTriggerRef.current?.focus();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(focusTrigger);
      else focusTrigger();
    }
  };

  const selected = preferences.selectedAvatarId ?? "codex";
  const selectedCustomPet = pets.find(pet => pet.id === selected) ?? null;
  const selectedBuiltInMeta = PET_SPECIES_LIST.find(pet => pet.id === selected) ?? null;
  const unavailable = !selectedBuiltInMeta && !selectedCustomPet;
  const sizePercent = Math.max(0, Math.min(100, ((sizeDraft - 80) / 144) * 100));

  const openFolder = async () => {
    const version = folderGeneration.current;
    setFolderError(null);
    try {
      await tauriInvoke("pets_open_folder");
    } catch (cause) {
      if (version === folderGeneration.current) setFolderError(`无法打开智能伙伴文件夹：${String(cause)}`);
    }
  };

  const handleToggleInAppMini = async () => {
    const next = !visible;
    if (next && desktopWindowVisible && typeof isTauriRuntime === "function" && isTauriRuntime()) {
      try {
        await tauriInvoke("mini_pet_window_hide");
      } catch {
        // continue toggling in-app mini
      }
    }
    if (mountedRef.current) onSetVisible(next);
  };

  const handleResetSize = () => {
    setSizeDraft(112);
    return save({ petSize: 112 });
  };

  return (
    <div className="settings-scroll-container pets-settings" aria-busy={busy}>
      {/* Live Preview Stage aligned to Official 26.1120 766401#eU */}
      <div
        className="pets-live-stage"
        data-testid="pets-live-stage"
        data-preview-species={selected}
        data-preview-size={sizeDraft}
      >
        <div className="pets-live-stage-viewport">
          {selectedCustomPet?.spritesheetDataUrl ? (
            <PetSprite
              spritesheetUrl={selectedCustomPet.spritesheetDataUrl}
              spriteVersionNumber={selectedCustomPet.spriteVersionNumber}
              size={sizeDraft}
              state="idle"
              respondToHover
              trackCursor
            />
          ) : isBuiltInPetSpecies(selected) ? (
            <BuiltInPetAvatar
              species={selected}
              size={sizeDraft}
              state="idle"
              respondToHover
              trackCursor
            />
          ) : (
            <span role="alert" className="pets-stage-unavailable">已选宠物当前不可用</span>
          )}
        </div>

        <button
          ref={customizeTriggerRef}
          type="button"
          className="pets-stage-customize-btn"
          aria-haspopup="dialog"
          aria-expanded={customizeOpen}
          disabled={!ready || busy}
          onClick={() => setCustomizeOpen(true)}
        >
          自定义
        </button>
      </div>

      <section className="settings-general-group" aria-labelledby="pets-pick-heading">
        <div className="pets-section-header">
          <div className="pets-section-heading-copy">
            <h2 id="pets-pick-heading">选择智能伙伴</h2>
            <p>智能伙伴可让你快速访问 ChatGPT</p>
          </div>
          <div className="pets-section-actions">
            <button type="button" className="pets-icon-btn" aria-label="刷新" title="刷新" disabled={busy} onClick={load}>
              <RefreshIcon />
            </button>
            <button
              id="pets-toggle-mini"
              type="button"
              className="pets-toolbar-btn"
              disabled={!ready || busy}
              onClick={() => void handleToggleInAppMini()}
            >
              {visible ? "隐藏 Mini" : "显示迷你界面"}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="pets-alert-banner">
            <span>{error}</span>
            <button type="button" className="secondary-btn-sm" disabled={busy} onClick={load}>重试</button>
          </div>
        )}
        {unavailable && (
          <div role="alert" className="pets-alert-banner">
            <span>已选宠物当前不可用，请刷新或重新选择。</span>
          </div>
        )}

        <div className="settings-general-card">
          {busy && (
            <div role="status" className="settings-general-row pets-loading-row">
              <SpinnerIcon />
              <span>正在加载自定义智能伙伴…</span>
            </div>
          )}

          {pets.map(pet => (
            <div key={pet.id} className="settings-general-row pets-avatar-row">
              <div className="pets-avatar-main">
                <div className="pets-avatar-thumb" data-avatar-id={pet.id}>
                  <PetSprite spritesheetUrl={pet.spritesheetDataUrl} spriteVersionNumber={pet.spriteVersionNumber} size={52} />
                </div>
                <div className="settings-general-copy">
                  <span className="pets-avatar-name">{pet.displayName}</span>
                  {pet.description && <p>{pet.description}</p>}
                </div>
              </div>
              <div className="pets-avatar-control">
                <button
                  type="button"
                  className="pets-select-btn"
                  aria-pressed={selected === pet.id}
                  disabled={!ready || busy || selected === pet.id}
                  onClick={() => save({ selectedAvatarId: pet.id })}
                >
                  {selected === pet.id ? "已选" : "选择"}
                </button>
              </div>
            </div>
          ))}

          {PET_SPECIES_LIST.map(pet => (
            <div key={pet.id} className="settings-general-row pets-avatar-row">
              <div className="pets-avatar-main">
                <div className="pets-avatar-thumb" data-avatar-id={pet.id}>
                  <BuiltInPetAvatar species={pet.id} size={46} state="idle" respondToHover />
                </div>
                <div className="settings-general-copy">
                  <span className="pets-avatar-name">{pet.name}</span>
                  <p>{BUILT_IN_DESCRIPTIONS[pet.id] || pet.desc}</p>
                </div>
              </div>
              <div className="pets-avatar-control">
                <button
                  type="button"
                  className="pets-select-btn"
                  aria-pressed={selected === pet.id}
                  disabled={!ready || busy || selected === pet.id}
                  onClick={() => save({ selectedAvatarId: pet.id })}
                >
                  {selected === pet.id ? "已选" : "选择"}
                </button>
              </div>
            </div>
          ))}

          <div className="settings-general-row pets-folder-row">
            <div className="settings-general-copy">
              <span>自定义智能伙伴</span>
              <p>从本地 pets/avatars 目录读取自定义精灵图和清单</p>
              {folderError && <p role="alert">{folderError}</p>}
            </div>
            <div className="settings-general-control">
              <button type="button" className="pets-ghost-btn" onClick={openFolder}>
                <span>打开文件夹</span>
                <OpenFolderIcon />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-general-group" aria-labelledby="pets-appearance-heading">
        <div className="pets-section-header">
          <h2 id="pets-appearance-heading">外观</h2>
        </div>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="pet-visibility">可见性</label>
              <p>选择让 Mini 常驻桌面还是按需显示</p>
            </div>
            <div className="settings-general-control">
              <GeneralPreferenceSelect
                id="pet-visibility"
                label="可见性"
                className="pets-visibility-select"
                value={preferences.petVisibility}
                disabled={!ready || busy}
                options={VISIBILITY_OPTIONS}
                onChange={value => save({ petVisibility: value as "always-visible" | "on-demand" })}
              />
            </div>
          </div>

          <div className="settings-general-row">
            <div className="settings-general-copy">
              <label htmlFor="pet-size">智能伙伴大小</label>
              <p>调整智能伙伴大小</p>
            </div>
            <div className="settings-general-control">
              <div className="pets-size-control">
                <input
                  id="pet-size"
                  className="pets-size-range"
                  type="range"
                  min={80}
                  max={224}
                  step={1}
                  value={sizeDraft}
                  disabled={!ready || busy}
                  style={{ "--pet-size-percent": `${sizePercent}%` } as React.CSSProperties}
                  onChange={event => setSizeDraft(Number(event.target.value))}
                  onPointerUp={event => save({ petSize: Number(event.currentTarget.value) })}
                  onKeyUp={event => save({ petSize: Number(event.currentTarget.value) })}
                  onBlur={event => save({ petSize: Number(event.currentTarget.value) })}
                />
                <span className="pets-size-readout">{sizeDraft} px</span>
                <button
                  type="button"
                  className="pets-ghost-btn"
                  disabled={!ready || busy}
                  onClick={handleResetSize}
                >
                  重置
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <dialog
        ref={customizeDialogRef}
        className="codex-modal-dialog pets-customize-dialog"
        aria-labelledby="pets-customize-dialog-title"
        onCancel={event => {
          event.preventDefault();
          closeCustomize(true);
        }}
        onMouseDown={event => {
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
            closeCustomize(true);
          }
        }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            closeCustomize(true);
          }
        }}
      >
        {customizeOpen && (
          <div className="pets-customize-dialog-body">
            <div className="pets-customize-dialog-header">
              <h3 id="pets-customize-dialog-title">自定义智能伙伴</h3>
              <button
                ref={customizeCloseRef}
                type="button"
                className="pets-icon-btn"
                aria-label="关闭"
                onClick={() => closeCustomize(true)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="settings-general-row pets-customize-size-row">
              <div className="settings-general-copy">
                <label htmlFor="pet-size-dialog">智能伙伴大小</label>
                <p>调整智能伙伴大小</p>
              </div>
              <div className="settings-general-control">
                <div className="pets-size-control">
                  <input
                    id="pet-size-dialog"
                    className="pets-size-range"
                    type="range"
                    min={80}
                    max={224}
                    step={1}
                    value={sizeDraft}
                    disabled={!ready || busy}
                    style={{ "--pet-size-percent": `${sizePercent}%` } as React.CSSProperties}
                    onChange={event => setSizeDraft(Number(event.target.value))}
                    onPointerUp={event => save({ petSize: Number(event.currentTarget.value) })}
                    onKeyUp={event => save({ petSize: Number(event.currentTarget.value) })}
                    onBlur={event => save({ petSize: Number(event.currentTarget.value) })}
                  />
                  <span className="pets-size-readout">{sizeDraft} px</span>
                  <button
                    type="button"
                    className="pets-ghost-btn"
                    disabled={!ready || busy}
                    onClick={handleResetSize}
                  >
                    重置
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
