import React from "react";
import "./SettingsGeneralRows.css";
import "./VoiceSettings.css";

export function VoiceSettings() {
  return (
    <div className="settings-scroll-container voice-settings">
      <p className="voice-overview">设置语音聊天和听写</p>

      <section className="settings-general-group" aria-labelledby="voice-realtime-heading">
        <h2 id="voice-realtime-heading" className="voice-section-heading">语音聊天</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span className="voice-row-title">语音聊天不可用</span>
              <p>你的账户或工作空间无法使用语音聊天</p>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-general-group" aria-labelledby="voice-dictation-heading">
        <h2 id="voice-dictation-heading" className="voice-section-heading">听写</h2>
        <div className="settings-general-card">
          <div className="settings-general-row">
            <div className="settings-general-copy">
              <span className="voice-row-title">语音输入不可用</span>
              <p>当前配置不支持听写</p>
            </div>
          </div>
          <div className="settings-general-row voice-host-boundary-row" role="status">
            <div className="settings-general-copy">
              <span className="voice-row-title">尚未连接官方语音设置服务</span>
              <p>无法读取语音语言、声音或实时语音访问权限；官方麦克风设备选择、全局听写快捷键、降低其他应用音量、听写提示音、最近录音和语音词典尚未接入，保持门控隐藏。</p>
              <p>当前输入框提供浏览器 Web Speech 听写回退，是否可用取决于浏览器或 WebView 及其麦克风权限。该回退仅插入草稿，使用浏览器语言，不会自动发送。</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
