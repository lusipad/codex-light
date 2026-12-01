import React from "react";
import "./SettingsGeneralRows.css";
import "./CloudPreferencesSettings.css";

const DISABLED_TOOLTIP = "需要登录并具备 Codex 云端权限后才能修改云端偏好设置";

/** Official 26.1120.6357.0 `cloud-settings` (`666047.aff98a886f.js`) surface.
 * Cloud preferences require the remote WHAM preferences API; when unavailable or
 * offline, render the exact official controls honestly disabled in-place. */
export function CloudPreferencesSettings() {
  return (
    <div className="settings-scroll-container cloud-preferences-settings" data-testid="cloud-preferences-settings">
      <div className="settings-general-card cloud-preferences-card" role="group" aria-label="云端偏好设置">
        <div className="settings-general-row" title={DISABLED_TOOLTIP}>
          <div className="settings-general-copy">
            <span id="cloud-diff-view-label" className="cloud-pref-label">差异视图</span>
            <p id="cloud-diff-view-desc">选择如何在云端聊天中显示更改</p>
          </div>
          <div className="settings-general-control">
            <div
              id="cloud-diff-view"
              role="group"
              className="cloud-pref-segmented"
              aria-label="差异视图"
              aria-labelledby="cloud-diff-view-label"
              aria-describedby="cloud-diff-view-desc"
            >
              <button
                type="button"
                aria-pressed={true}
                disabled
                title={DISABLED_TOOLTIP}
              >
                统一
              </button>
              <button
                type="button"
                aria-pressed={false}
                disabled
                title={DISABLED_TOOLTIP}
              >
                分栏
              </button>
            </div>
          </div>
        </div>

        <div className="settings-general-row cloud-branch-format-row" title={DISABLED_TOOLTIP}>
          <div className="settings-general-copy">
            <label htmlFor="cloud-branch-format-input" className="cloud-pref-label">分支格式</label>
            <p id="cloud-branch-format-desc">可用占位符</p>
          </div>
          <div className="settings-general-control cloud-branch-format-control">
            <input
              id="cloud-branch-format-input"
              type="text"
              className="cloud-branch-format-input"
              aria-label="分支格式模式"
              aria-describedby="cloud-branch-format-desc"
              placeholder="codex/{pattern}"
              value=""
              disabled
              title={DISABLED_TOOLTIP}
              onChange={() => {}}
            />
            <button
              type="button"
              className="cloud-pref-save-btn"
              disabled
              title={DISABLED_TOOLTIP}
            >
              保存
            </button>
          </div>
        </div>
      </div>

      <p role="status" className="cloud-pref-status-note">
        尚未连接云端偏好服务，当前控件处于只读置灰状态。
      </p>
    </div>
  );
}
