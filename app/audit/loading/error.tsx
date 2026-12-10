"use client";

import { Home } from "lucide-react";
import { RouteErrorView } from "@/components/route-error-view";

/**
 * Boundary for /audit/loading. The loading screen kicks off the audit
 * fetch on mount — if that segment throws during render, offer a retry
 * that re-mounts the pipeline (same URL) plus an escape hatch home.
 */
export default function AuditLoadingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      logLabel="Audit loading route error:"
      badge="Audit interrupted"
      title="The audit screen failed to load"
      description="Retrying restarts the loading screen for the same URL — it does not lose anything because no audit had finished yet."
      retryLabel="Restart the audit screen"
      onRetry={reset}
      secondaryHref="/"
      secondaryLabel="Back home"
      secondaryIcon={<Home aria-hidden="true" className="size-4" />}
      align="start"
    />
  );
}
