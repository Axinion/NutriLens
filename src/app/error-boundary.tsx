import { Component } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="fatal-error">
          <h1>This page couldn’t load.</h1>
          <p>
            Your saved preferences have not been removed. Keep the local server
            running and try again.
          </p>
          <Button onClick={() => window.location.reload()}>
            Reload NutriLens
          </Button>
          <p>
            <a href="/recovery">Open backup & recovery</a> to save an emergency
            copy or restore a validated backup.
          </p>
        </main>
      );
    return this.props.children;
  }
}
