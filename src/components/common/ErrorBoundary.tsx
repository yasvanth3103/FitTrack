import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

/** Keeps a rendering error in one page from blanking the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error("FitTrack render error:", error, info.componentStack); }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <div className="card error-card" role="alert">
      <AlertTriangle size={22}/>
      <div><strong>This section couldn't be displayed.</strong><p>{this.state.error.message}</p>
        <button className="btn btn-ghost" onClick={() => this.setState({ error: null })}>Try again</button>
        <button className="btn btn-ghost" onClick={() => window.location.reload()}>Reload app</button>
      </div>
    </div>;
  }
}
