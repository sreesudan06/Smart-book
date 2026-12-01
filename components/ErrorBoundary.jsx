import React from 'react';

/**
 * Catches rendering errors anywhere below it and shows a recovery screen
 * instead of a blank page. Errors are logged to the console.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('FAREXO crashed:', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    // Navigating to another page clears the error
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="auth-page">
        <div className="auth-card crash-card" role="alert">
          <div className="crash-card__icon" aria-hidden="true">🛞</div>
          <h1 className="onb-title">Something went wrong</h1>
          <p className="auth-tagline">
            This page hit an unexpected error. Your rides and settings are safe.
          </p>
          <div className="crash-card__actions">
            <button type="button" className="auth-btn-primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
            <a href="/dashboard" className="auth-btn-google">Go to dashboard</a>
          </div>
        </div>
      </div>
    );
  }
}
