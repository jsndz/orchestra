import { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error caught by ErrorBoundary:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] h-full p-8 bg-slate-900/80 backdrop-blur-md rounded-xl border border-red-500/30 text-center">
          <div className="p-3 bg-red-500/10 rounded-full mb-4 text-red-400 border border-red-500/20">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-100 mb-2">
            {this.props.fallbackTitle || "Something went wrong"}
          </h2>
          <div className="max-w-2xl w-full text-left my-4 p-3 bg-black/80 border border-red-500/30 text-red-400 font-mono text-xs overflow-auto max-h-60 select-text">
            <div className="font-bold mb-1 text-red-300">
              {this.state.error?.name}: {this.state.error?.message}
            </div>
            {this.state.error?.stack && (
              <pre className="text-[11px] text-muted-foreground whitespace-pre-wrap leading-tight">
                {this.state.error.stack}
              </pre>
            )}
          </div>
          <button
            onClick={this.handleReset}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-lg border border-slate-700 transition-colors shadow-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
