"use client";

import { Home } from "lucide-react";
import { RouteErrorView } from "@/components/route-error-view";

/**
 * Root error boundary for the whole app (Next.js `app/error.tsx`).
 * Catches render-time failures in any route segment without its own
 * boundary. Calm entry (fade-in, no red flash-bang); retry re-runs only
 * the failed segment via `reset`, never a full page reload.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      logLabel="App route error:"
      badge="Something went wrong"
      title="This page couldn't load"
      description="The failed section stopped before it could finish rendering — your last audit is still saved in this tab. Retrying re-renders only this section, not the whole audit."
      retryLabel="Try this section again"
      onRetry={reset}
      secondaryHref="/"
      secondaryLabel="Go home"
      secondaryIcon={<Home aria-hidden="true" className="size-4" />}
    />
  );
}
