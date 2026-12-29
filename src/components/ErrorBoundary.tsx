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
    let readable = 'Sorry, something went wrong showing this page.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error) {
        readable = parsed.error.includes('permission')
          ? `Permission error accessing ${parsed.path || 'data'}. Please sign in and try again.`
          : parsed.error;
      }
    } catch {
      const msg = (error.message || '').split('\n')[0].trim();
      if (msg && msg.length <= 220) {
        readable = msg;
      } else if (msg) {
        readable = `${msg.slice(0, 217)}...`;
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
          <p className="font-mono text-xs text-[#65594E]">Oops</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-[#2B241E]">
            This page hit a snag
          </h1>
          <p className="mt-3 max-w-full break-words text-sm leading-relaxed text-[#65594E]">
            {this.state.message}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="rounded-lg border border-[#C7B9A5] bg-[#FCF9F4] px-5 py-2.5 text-sm font-medium text-[#2B241E] transition-colors hover:border-[#2F4A3A]"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23382C]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
