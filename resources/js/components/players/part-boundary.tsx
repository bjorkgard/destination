import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';

type Props = { fallback: ReactNode; children: ReactNode };

/** Keeps a crash in a game's part of the profile in its own place. React has no error boundary without a class. */
export class PartBoundary extends Component<Props, { hasFailed: boolean }> {
    state = { hasFailed: false };

    static getDerivedStateFromError() {
        return { hasFailed: true };
    }

    render() {
        const { fallback, children } = this.props;

        // React's server renderer passes error boundaries by, but stops at a Suspense. The tests render so.
        return this.state.hasFailed ? (
            fallback
        ) : (
            <Suspense fallback={fallback}>{children}</Suspense>
        );
    }
}
