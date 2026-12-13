import { Component, type ReactNode } from "react";

export default class StartupBoundary extends Component<{
  children: ReactNode;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="startup-recovery">
        <h1>Çalışma alanı açılamadı</h1>
        <p>Uygulamayı yeniden yükleyebilirsin.</p>
        <button onClick={() => window.location.reload()}>Yeniden yükle</button>
      </main>
    );
  }
}
