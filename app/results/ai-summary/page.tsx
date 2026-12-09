"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CircleAlert,
  Info,
} from "lucide-react";
import { Chat } from "@/components/chat";
import {
  type Recommendation,
} from "@/lib/audit-types";
import {
  getAuditSnapshot,
  subscribeAuditStorage,
} from "@/lib/audit-storage";
import { cn } from "@/lib/utils";

const severityMeta: Record<
  Recommendation["severity"],
  { label: string; icon: typeof AlertTriangle; badge: string; iconColor: string }
> = {
  high: {
    label: "High priority",
    icon: CircleAlert,
    badge: "bg-danger-bg text-danger",
    iconColor: "text-danger",
  },
  medium: {
    label: "Medium priority",
    icon: AlertTriangle,
    badge: "bg-warning-bg text-warning",
    iconColor: "text-warning",
  },
  low: {
    label: "Low priority",
    icon: Info,
    badge: "bg-muted text-muted-foreground",
    iconColor: "text-muted-foreground",
  },
};

function RecommendationRow({
  recommendation,
  index,
}: {
  recommendation: Recommendation;
  index: number;
}) {
  const meta = severityMeta[recommendation.severity];
  const Icon = meta.icon;

  return (
    <article className="py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">
          {index + 1}. {recommendation.title}
        </h3>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
            meta.badge
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" />
          {meta.label}
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        {recommendation.body}
      </p>
      <div className="mt-2.5 flex items-start gap-2 border-l-2 border-border pl-3">
        <ArrowRight
          aria-hidden="true"
          className={cn("mt-0.5 size-4 shrink-0", meta.iconColor)}
        />
        <p className="text-sm font-medium text-foreground">
          {recommendation.action}
        </p>
      </div>
    </article>
  );
}

export default function AiSummaryPage() {
  // Tri-state like the dashboard: undefined = loading, null = no audit
  // stored (empty state, chat hidden), AuditResult = render normally.
  // Read synchronously via useSyncExternalStore so navigation paints the
  // current audit on the first frame — the chat (keyed by audit.url)
  // always mounts against fresh data, never a stale previous run.
  const audit = useSyncExternalStore(
    subscribeAuditStorage,
    getAuditSnapshot,
    () => undefined
  );

  if (audit === undefined) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading AI summary">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (audit === null) {
    return (
      <div className="flex flex-col items-center gap-6 py-12 text-center motion-safe:animate-in motion-safe:fade-in-0">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Nothing to summarize yet
        </h1>
        <p className="max-w-prose text-base text-muted-foreground sm:text-lg">
          Run an SEO audit first — then the assistant can explain your results
          in plain language and tell you what to fix.
        </p>
        <div className="flex flex-col items-center gap-5 pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Run an audit
          </Link>
          <div className="flex flex-col items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              No site handy? Try an example:
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/audit/loading?url=https%3A%2F%2Fexample.com"
                className="inline-flex min-h-[36px] items-center rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-card-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                example.com
              </Link>
              <Link
                href="/audit/loading?url=https%3A%2F%2Fwww.wikipedia.org"
                className="inline-flex min-h-[36px] items-center rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-card-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                wikipedia.org
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-8">
      <section aria-labelledby="summary-heading">
        <h1
          id="summary-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
          What your results mean
        </h1>
        <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">
          Ask anything about the audit for{" "}
          <span className="font-medium text-foreground">{audit.url}</span> — the
          assistant answers in plain language.
        </p>
      </section>

      <div className="grid w-full items-start gap-6 lg:grid-cols-12">
        {/*
          Keyed by audit domain: a new audit mounts a brand-new Chat, so
          neither in-memory messages nor the persisted conversation from a
          previous site can leak into the new summary.
        */}
        <div className="min-w-0 lg:col-span-7">
          <Chat key={audit.url} audit={audit} />
        </div>

        <section
          aria-labelledby="fixes-heading"
          className="min-w-0 lg:sticky lg:top-20 lg:col-span-5"
        >
          <h2
            id="fixes-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            What to fix, in order
          </h2>
          {audit.recommendations.length > 0 ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {audit.recommendations.map((recommendation, index) => (
                <RecommendationRow
                  key={recommendation.id}
                  recommendation={recommendation}
                  index={index}
                />
              ))}
            </div>
          ) : (
            <p className="mt-4 border-y border-border py-4 text-sm text-muted-foreground">
              No recommendations yet — run an audit first, or all checks passed.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}