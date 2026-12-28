import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallbackTitle?: string;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
}

/**
 * Catches unexpected rendering errors and presents a safe recovery UI
 * without exposing raw stack traces or internal state.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally omit raw error payloads and stack traces from the UI.
  }

  private readonly handleReset = (): void => {
    this.setState({ hasError: false });
  };

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section className="container" role="alert" style={{ paddingBlock: '3rem' }}>
          <div className="surface-panel empty-state">
            <h2 className="empty-state-title">
              {this.props.fallbackTitle ?? 'Something went wrong displaying this view'}
            </h2>
            <p className="empty-state-body">
              The ledger encountered an unexpected display issue. Your filter session can be
              restarted safely below.
            </p>
            <button type="button" className="btn-primary" onClick={this.handleReset}>
              Try again
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
