import React from 'react';
import { AlertCircle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Babita Fitness UI error boundary:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F3] text-[#1C261F] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] p-8 text-center shadow-[0_12px_48px_rgba(16,36,25,0.08)]">
            <div className="mx-auto mb-4 inline-flex h-11 w-11 items-center justify-center rounded-sm bg-[#F4E3E1] text-[#8F2D27]">
              <AlertCircle className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Babita Fitness</p>
            <h1 className="mt-1 font-serif text-2xl font-medium text-[#163324]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5D6B61]">
              We ran into a temporary issue while loading this page. Your saved studio records are
              safe.
            </p>
            {this.state.errorMessage && (
              <p className="mt-3 rounded-sm border border-[#EAE4D7] bg-[#FAF8F3] px-3 py-2 font-mono text-xs text-[#6B776E] break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#1B3B2B] px-5 py-2.5 text-sm font-medium text-[#FDFCF9] transition-colors hover:bg-[#142D20] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center justify-center gap-2 rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-5 py-2.5 text-sm font-medium text-[#163324] transition-colors hover:bg-[#F3EFE6] cursor-pointer"
              >
                <Home className="h-4 w-4" />
                Return Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
