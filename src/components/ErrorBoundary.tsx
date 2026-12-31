import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Campus Bite ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-light-surface text-light-on-surface px-6 py-12">
          <div className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/80 p-8 flex flex-col gap-4 text-center shadow-sm">
            <h1 className="font-headline text-[24px] font-semibold text-light-on-surface">
              Something went wrong
            </h1>
            <p className="text-body-sm text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mx-auto inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary text-label-md font-semibold hover:bg-light-primary-container transition-colors cursor-pointer"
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
