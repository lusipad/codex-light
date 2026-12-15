import React, { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  validateTemporaryCustomProvider,
  type TemporaryCustomModelProvider,
  type TemporaryProviderAuthMode,
} from "../modelProviders";
import "./GatewaysSettings.css";

export interface TemporaryProviderDialogProps {
  open: boolean;
  editingProvider?: TemporaryCustomModelProvider | null;
  existingProviderIds: string[];
  onClose: () => void;
  onSave: (provider: TemporaryCustomModelProvider, isEdit: boolean) => void;
}

export const TemporaryProviderDialog: React.FC<TemporaryProviderDialogProps> = ({
  open,
  editingProvider = null,
  existingProviderIds,
  onClose,
  onSave,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [modelsText, setModelsText] = useState("");
  const [authMode, setAuthMode] = useState<TemporaryProviderAuthMode>("apiKey");
  const [apiKey, setApiKey] = useState("");
  const [envKey, setEnvKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowApiKey(false);
    if (editingProvider) {
      setName(editingProvider.name);
      setBaseUrl(editingProvider.baseUrl);
      setModelsText(editingProvider.models.join(", "));
      setAuthMode(editingProvider.authMode);
      setApiKey(editingProvider.apiKey || "");
      setEnvKey(editingProvider.envKey || "");
    } else {
      setName("");
      setBaseUrl("");
      setModelsText("");
      setAuthMode("apiKey");
      setApiKey("");
      setEnvKey("");
    }
  }, [open, editingProvider]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  const isEdit = Boolean(editingProvider);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateTemporaryCustomProvider(
      {
        id: editingProvider?.id,
        name,
        baseUrl,
        modelsText,
        authMode,
        apiKey,
        envKey,
      },
      existingProviderIds
    );
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    setError(null);
    onSave(validation.value, isEdit);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="gateways-dialog temp-provider-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect?.();
        if (
          rect &&
          (event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom)
        ) {
          onClose();
        }
      }}
    >
      <form className="gateways-dialog-form" onSubmit={handleSubmit}>
        <h4 id={titleId}>{isEdit ? "编辑临时服务提供商" : "新建临时服务提供商"}</h4>
        <p className="temp-provider-notice" role="note">
          仅保存在当前会话内存中，<strong>绝不写入 config.toml 或本地磁盘</strong>，关闭应用后自动清除。
        </p>

        <div className="gateways-field">
          <label htmlFor="temp-provider-name">显示名称</label>
          <input
            id="temp-provider-name"
            type="text"
            placeholder="例如 DeepSeek 临时 / 本地 vLLM"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="gateways-field">
          <label htmlFor="temp-provider-url">Base URL（OpenAI Responses 兼容接口）</label>
          <input
            id="temp-provider-url"
            type="url"
            placeholder="https://api.example.com/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </div>

        <div className="gateways-field">
          <label htmlFor="temp-provider-models">模型 ID（首个为默认，多个用逗号分隔）</label>
          <input
            id="temp-provider-models"
            type="text"
            placeholder="例如 gpt-5.4, deepseek-chat"
            value={modelsText}
            onChange={(e) => setModelsText(e.target.value)}
          />
        </div>

        <div className="gateways-field">
          <label>认证方式</label>
          <div className="temp-provider-auth-tabs" role="radiogroup" aria-label="临时提供商认证方式">
            <button
              type="button"
              role="radio"
              aria-checked={authMode === "apiKey"}
              className={`temp-provider-auth-tab ${authMode === "apiKey" ? "active" : ""}`}
              onClick={() => setAuthMode("apiKey")}
            >
              API Key（仅内存）
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={authMode === "envKey"}
              className={`temp-provider-auth-tab ${authMode === "envKey" ? "active" : ""}`}
              onClick={() => setAuthMode("envKey")}
            >
              环境变量名
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={authMode === "none"}
              className={`temp-provider-auth-tab ${authMode === "none" ? "active" : ""}`}
              onClick={() => setAuthMode("none")}
            >
              无需密钥
            </button>
          </div>
        </div>

        {authMode === "apiKey" && (
          <div className="gateways-field">
            <label htmlFor="temp-provider-apikey">API Key</label>
            <div className="temp-provider-secret-wrap">
              <input
                id="temp-provider-apikey"
                type={showApiKey ? "text" : "password"}
                placeholder="sk-..."
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <button
                type="button"
                className="temp-provider-secret-toggle"
                aria-label={showApiKey ? "隐藏 API Key" : "显示 API Key"}
                onClick={() => setShowApiKey((v) => !v)}
              >
                {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        )}

        {authMode === "envKey" && (
          <div className="gateways-field">
            <label htmlFor="temp-provider-envkey">本机环境变量名</label>
            <input
              id="temp-provider-envkey"
              type="text"
              placeholder="例如 DEEPSEEK_API_KEY"
              autoComplete="off"
              spellCheck={false}
              value={envKey}
              onChange={(e) => setEnvKey(e.target.value)}
            />
          </div>
        )}

        <p className="temp-provider-wire-note">
          协议格式：<code>responses</code>（Codex 0.177+ 要求 OpenAI Responses API）
        </p>

        {error && (
          <div className="gateways-error-inline" role="alert">
            {error}
          </div>
        )}

        <div className="gateways-dialog-actions">
          <button type="button" className="gateways-secondary-btn" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="gateways-primary-btn">
            {isEdit ? "保存并保持临时切换" : "创建并临时切换"}
          </button>
        </div>
      </form>
    </dialog>
  );
};
