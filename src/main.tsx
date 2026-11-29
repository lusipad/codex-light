import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./styles.css";

interface RootErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  state: RootErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("RootErrorBoundary caught render error:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            padding: 24,
            gap: 12,
            background: "var(--bg-primary, #ffffff)",
            color: "var(--text-primary, #1a1c1f)",
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>界面渲染遇到异常</h2>
          <p style={{ margin: 0, maxWidth: 520, fontSize: 13, color: "var(--text-secondary, #5d5d5d)", textAlign: "center" }}>
            {this.state.error.message || "发生了未预期的渲染错误。"}
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={() => window.location.reload()}
          >
            重新加载窗口
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function RootRouter() {
  return (
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <RootRouter />
  </React.StrictMode>
);
