import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error details intentionally withheld from UI.
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main id="main-content" className="app-main">
          <div className="alert alert-error" role="alert">
            <strong>Application Error</strong>
            <span>An unexpected interface error occurred. Reload the page to continue.</span>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.location.assign('/')}
              >
                Reload CampusDesk
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
