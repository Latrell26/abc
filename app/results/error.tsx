"use client";

import { LayoutDashboard } from "lucide-react";
import { RouteErrorView } from "@/components/route-error-view";

/**
 * Boundary for /results and /results/ai-summary. A render failure here
 * must never nuke the saved audit — reset re-renders the dashboard
 * against the same sessionStorage data.
 */
export default function ResultsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      logLabel="Results route error:"
      badge="Results failed to render"
      title="Your audit data is safe"
      description="The dashboard hit a rendering error. Retrying re-renders this view from the saved audit in this tab — it does not re-run the audit or clear your chat."
      retryLabel="Re-render results"
      onRetry={reset}
      secondaryHref="/results"
      secondaryLabel="Back to dashboard"
      secondaryIcon={<LayoutDashboard aria-hidden="true" className="size-4" />}
    />
  );
}
