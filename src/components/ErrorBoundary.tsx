import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'An unexpected error occurred while rendering this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        readable = parsed.error.includes('permission')
          ? `Permission error accessing ${parsed.path || 'data'}. Please sign in and retry.`
          : parsed.error;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('QuadMarket ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center px-6 py-20">
          <p className="font-mono text-xs text-[#59616B]">Recovery Mode</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-[#14181F]">
            Something interrupted this page
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#59616B]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
            className="mt-6 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#132C47]"
          >
            Reload QuadMarket
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
