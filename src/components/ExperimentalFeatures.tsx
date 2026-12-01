import React, { useEffect, useRef, useState } from "react";
import { loadBetaFeatures, saveBetaFeature } from "../experimentalFeatures";
import type { ExperimentalFeature } from "../config";

export function ExperimentalFeatures({ connected }: { connected: boolean }) {
  const [features, setFeatures] = useState<ExperimentalFeature[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);

  const load = async () => {
    if (!connected || pending.current) return;
    pending.current = true;
    const version = generation.current;
    setBusy(true);
    setReady(false);
    setError(null);
    try {
      const result = await loadBetaFeatures();
      if (version !== generation.current) return;
      setFeatures(result);
      setReady(true);
    } catch (cause) {
      if (version === generation.current) setError(`无法读取实验功能：${String(cause)}`);
    } finally {
      if (version === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  useEffect(() => {
    setReady(false);
    setFeatures([]);
    setBusy(false);
    setError(null);
    void load();
    return () => {
      generation.current += 1;
      pending.current = false;
    };
  }, [connected]);

  const toggle = async (feature: ExperimentalFeature) => {
    if (!connected || !ready || pending.current) return;
    pending.current = true;
    const version = generation.current;
    setBusy(true);
    setError(null);
    try {
      const result = await saveBetaFeature(feature.name, !feature.enabled);
      if (version !== generation.current) return;
      setFeatures(previous => previous.map(item => item.name === feature.name ? { ...item, enabled: result.enabled } : item));
      setNotice(
        result.overridden
          ? "已保存，但当前值被其他配置层覆盖。重启 Codex 以应用实验功能更改。"
          : "重启 Codex 以应用实验功能更改。",
      );
    } catch (cause) {
      if (version === generation.current) {
        setError(String(cause));
        setReady(false);
      }
    } finally {
      if (version === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  return (
    <section
      className="settings-flat-section settings-general-group experimental-features-section"
      aria-labelledby="experimental-features-heading"
      aria-busy={busy}
    >
      <div className="experimental-features-header">
        <h3 id="experimental-features-heading">实验功能 (Beta)</h3>
        {notice && (
          <p role="status" className="experimental-features-restart-note">
            {notice}
          </p>
        )}
      </div>

      <div className="settings-general-card">
        {!connected && (
          <div className="settings-general-row experimental-features-status-row" role="status">
            <div className="settings-general-copy">
              <p>连接 App-Server 后读取实验功能。</p>
            </div>
          </div>
        )}

        {connected && busy && !features.length && (
          <div className="settings-general-row experimental-features-status-row" role="status">
            <div className="settings-general-copy">
              <p>正在加载实验功能…</p>
            </div>
          </div>
        )}

        {error && (
          <div className="settings-general-row experimental-features-error-row" role="alert">
            <div className="settings-general-copy">
              <span>{error}</span>
            </div>
            <div className="settings-general-control">
              <button
                type="button"
                className="agent-configuration-open"
                disabled={!connected || busy}
                onClick={load}
              >
                重试
              </button>
            </div>
          </div>
        )}

        {ready && !features.length && !error && (
          <div className="settings-general-row experimental-features-status-row">
            <div className="settings-general-copy">
              <p>没有可用的测试版实验功能</p>
            </div>
          </div>
        )}

        {features.map(feature => {
          const inputId = `experimental-feature-${feature.name}`;
          const label = feature.displayName || feature.name;
          return (
            <div className="settings-general-row" key={feature.name}>
              <div className="settings-general-copy">
                <label htmlFor={inputId}>{label}</label>
                {feature.description && <p>{feature.description}</p>}
              </div>
              <div className="settings-general-control">
                <label className="switch-control">
                  <input
                    id={inputId}
                    type="checkbox"
                    role="switch"
                    aria-label={label}
                    checked={feature.enabled}
                    disabled={!connected || !ready || busy}
                    onChange={() => toggle(feature)}
                  />
                  <span className="switch-slider" aria-hidden="true" />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
