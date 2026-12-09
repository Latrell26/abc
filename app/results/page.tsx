"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { ScoreGauge } from "@/components/score-gauge";
import { SpeedChart } from "@/components/speed-chart";
import {
  scoreTone,
  type AuditCheck,
  type AuditResult,
  type CheckStatus,
} from "@/lib/audit-types";
import { getAuditSnapshot, subscribeAuditStorage } from "@/lib/audit-storage";
import { cn } from "@/lib/utils";

const statusMeta: Record<
  CheckStatus,
  { label: string; icon: typeof CheckCircle2; text: string; bg: string }
> = {
  pass: {
    label: "Pass",
    icon: CheckCircle2,
    text: "text-success",
    bg: "bg-success-bg",
  },
  partial: {
    label: "Partial",
    icon: AlertTriangle,
    text: "text-warning",
    bg: "bg-warning-bg",
  },
  fail: {
    label: "Fail",
    icon: XCircle,
    text: "text-danger",
    bg: "bg-danger-bg",
  },
};

function StatusPill({ status }: { status: CheckStatus }) {
  const meta = statusMeta[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        meta.bg,
        meta.text,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {meta.label}
    </span>
  );
}

function CheckRow({ check }: { check: AuditCheck }) {
  return (
    <div className="py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{check.label}</h3>
        <StatusPill status={check.status} />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{check.verdict}</p>
      {check.details.length > 0 ? (
        <details className="group mt-2.5">
          <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center gap-1 rounded px-1 -ml-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
            <span
              aria-hidden="true"
              className="transition-transform group-open:rotate-90"
            >
              ›
            </span>
            Show details
          </summary>
          <ul className="mt-2 space-y-1.5 border-l-2 border-border pl-3">
            {check.details.map((detail) => (
              <li key={detail} className="text-sm text-muted-foreground">
                {detail}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function OverviewSummary({ audit }: { audit: AuditResult }) {
  const passed = audit.checks.filter((c) => c.status === "pass").length;
  const failed = audit.checks.filter((c) => c.status === "fail").length;
  const partial = audit.checks.filter((c) => c.status === "partial").length;
  const tone = scoreTone(audit.overallScore);
  const speedTone =
    audit.pageSpeedScore >= 0 ? scoreTone(audit.pageSpeedScore) : null;

  return (
    <div className="mt-6 grid w-full items-center gap-8 border-y border-border py-8 lg:grid-cols-12">
      <div className="flex flex-col items-center gap-3 lg:col-span-4 lg:border-r lg:border-border lg:pr-8">
        <ScoreGauge value={audit.overallScore} label="Overall SEO" />
        <p className="max-w-[16rem] text-center text-sm text-muted-foreground">
          {tone === "success"
            ? "Solid fundamentals — your site is in good shape."
            : tone === "warning"
              ? "You're on the right track, but a few fixes will move the needle."
              : "Several issues are holding your site back in search results."}
        </p>
      </div>

      <div className="flex flex-col justify-between gap-6 lg:col-span-8">
        <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="border-l-2 border-success/50 pl-4">
            <dt className="text-xs font-medium text-muted-foreground">
              Checks passed
            </dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums text-success">
              {passed}{" "}
              <span className="text-sm font-medium text-muted-foreground">
                / {audit.checks.length}
              </span>
            </dd>
          </div>
          <div className="border-l-2 border-border pl-4">
            <dt className="text-xs font-medium text-muted-foreground">
              Speed score
            </dt>
            <dd
              className={cn(
                "mt-1 text-3xl font-bold tabular-nums",
                speedTone === "success"
                  ? "text-success"
                  : speedTone === "warning"
                    ? "text-warning"
                    : speedTone === "danger"
                      ? "text-danger"
                      : "text-muted-foreground",
              )}
            >
              {audit.pageSpeedScore >= 0 ? (
                <>
                  {audit.pageSpeedScore}{" "}
                  <span className="text-sm font-medium text-muted-foreground">
                    / 100
                  </span>
                </>
              ) : (
                <span className="text-lg font-semibold">N/A</span>
              )}
            </dd>
          </div>
          <div className="border-l-2 border-danger/50 pl-4">
            <dt className="text-xs font-medium text-muted-foreground">
              Needs attention
            </dt>
            <dd className="mt-1 text-3xl font-bold tabular-nums text-danger">
              {failed + partial}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">
            Want a plain-language breakdown and prioritized fix list?
          </p>
          <Link
            href="/results/ai-summary"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            Open AI Summary
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage() {
  const audit = useSyncExternalStore(
    subscribeAuditStorage,
    getAuditSnapshot,
    () => undefined,
  );
  const router = useRouter();

  if (audit === undefined) {
    return (
      <div
        className="flex flex-col gap-8"
        aria-busy="true"
        aria-label="Loading audit results"
      >
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="grid w-full gap-4 lg:grid-cols-3">
          <div className="h-56 animate-pulse rounded-xl bg-muted" />
          <div className="h-56 animate-pulse rounded-xl bg-muted lg:col-span-2" />
        </div>
        <div className="grid w-full gap-4 sm:grid-cols-2">
          <div className="h-28 animate-pulse rounded-xl bg-muted" />
          <div className="h-28 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  if (audit === null) {
    return (
      <div className="flex flex-col items-center gap-6 py-12 text-center motion-safe:animate-in motion-safe:fade-in-0">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Run your first SEO audit
        </h1>
        <p className="max-w-prose text-base text-muted-foreground sm:text-lg">
          There are no audit results to show yet. Enter your website URL on the
          home page and we will check its SEO health, speed, and what to fix.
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

  const pipelineFailed = audit.overallScore === -1;
  const totalPages = audit.totalPages ?? 1;
  const failedPages = (audit.pages ?? []).filter((p) => p.status !== "success");
  const allPages = audit.pages ?? [];
  const auditedPages = allPages.filter((p) => p.status === "success");
  const speedMeasuredPages = auditedPages.filter(
    (p) => p.pageSpeedScore >= 0,
  ).length;

  if (pipelineFailed) {
    return (
      <div className="flex flex-col items-center gap-6 py-12 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          SEO Audit Total Failure
        </h1>
        <p className="max-w-prose text-base text-muted-foreground sm:text-lg">
          {audit.failureReason ??
            "Unfortunately, we were not able to complete the audit of this page."}
        </p>
        <p className="max-w-prose text-sm text-muted-foreground">
          This can happen if the site is unreachable, the robots.txt or
          sitemap.xml cannot be found, or Google PageSpeed Insights quota has
          been exhausted.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex min-h-[44px] items-center rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Retry Audit
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  const isSinglePage = totalPages === 1;

  return (
    <div className="flex flex-col gap-12 pb-12">
      <section aria-labelledby="score-heading">
        <h1
          id="score-heading"
          className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
          Your SEO report
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Audit of{" "}
          <span className="font-medium break-all text-foreground">
            {audit.url}
          </span>
          {!isSinglePage ? ` — ${totalPages} pages` : ""} —{" "}
          {new Date().toLocaleDateString(undefined, {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>

        {isSinglePage ? (
          <p className="mt-3 rounded-lg border border-warning/30 bg-warning-bg px-4 py-2.5 text-sm text-warning">
            <strong>Audited 1 page only</strong> — results reflect this single
            page. For a full site audit, add more URLs or check that sitemap.xml
            is accessible.
          </p>
        ) : null}

        {!isSinglePage && failedPages.length > 0 ? (
          <div
            role="note"
            aria-label="Pages that could not be audited"
            className="mt-4 rounded-xl border border-warning/30 bg-warning-bg p-4"
          >
            <p className="text-sm font-semibold text-warning">
              {failedPages.length} of {totalPages} pages could not be audited —
              scores reflect the pages that completed.
            </p>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {failedPages.slice(0, 4).map((page) => (
                <li key={page.url} className="break-all">
                  <span className="font-medium">{page.url}</span>
                  {page.error ? ` — ${page.error}` : ""}
                </li>
              ))}
              {failedPages.length > 4 ? (
                <li>…and {failedPages.length - 4} more.</li>
              ) : null}
            </ul>
          </div>
        ) : null}

        <OverviewSummary audit={audit} />
      </section>

      <section aria-labelledby="checks-heading">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2
            id="checks-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Technical checks
          </h2>
          <p className="text-xs text-muted-foreground">
            Expand any check to see what we found
          </p>
        </div>
        <div className="mt-4 grid w-full gap-x-10 divide-y divide-border border-y border-border sm:grid-cols-2">
          {audit.checks.map((check) => (
            <CheckRow key={check.id} check={check} />
          ))}
        </div>
      </section>

      <section aria-labelledby="speed-heading">
        <div className="flex flex-col gap-1">
          <h2
            id="speed-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Page speed
          </h2>
          <p className="text-xs text-muted-foreground">
            Lab metrics from Google PageSpeed Insights
          </p>
          {isSinglePage &&
          audit.pageSpeedScore === -1 &&
          audit.pageSpeedError ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Speed not measured on the server — {audit.pageSpeedError}.
            </p>
          ) : null}
          {!isSinglePage &&
          auditedPages.length > 0 &&
          speedMeasuredPages < auditedPages.length ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Speed measured on {speedMeasuredPages} of {auditedPages.length}{" "}
              {auditedPages.length === 1 ? "page" : "pages"} — the remaining
              PageSpeed calls were skipped as the server time budget ran out.
            </p>
          ) : null}
        </div>
        <div className="mt-5 grid w-full gap-8 border-y border-border py-6 lg:grid-cols-[auto_1fr] lg:items-center">
          <div className="flex items-center justify-center lg:pr-4">
            <ScoreGauge
              value={audit.pageSpeedScore}
              label="Performance"
              size={140}
            />
          </div>
          <SpeedChart metrics={audit.psiMetrics} />
        </div>
      </section>

      {!isSinglePage && allPages.length > 0 ? (
        <section aria-labelledby="pages-heading">
          <div>
            <h2
              id="pages-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Pages audited — {auditedPages.length} of {totalPages}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Every discovered page with its per-page result — speed measured on{" "}
              {speedMeasuredPages} of {auditedPages.length}.
            </p>
          </div>
          <div className="mt-4 overflow-x-auto border-y border-border">
            <table className="w-full min-w-[38rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Page
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Overall
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Speed
                  </th>
                  <th scope="col" className="py-2.5 font-medium">
                    Note
                  </th>
                </tr>
              </thead>
              <tbody>
                {allPages.map((page) => {
                  const checkValues = Object.values(page.checks ?? {});
                  const passedCount = checkValues.filter(
                    (s) => s === "pass",
                  ).length;
                  return (
                    <tr
                      key={page.url}
                      className="border-b border-border/60 transition-colors hover:bg-muted/40 last:border-0"
                    >
                      <td className="py-3 pr-4 font-medium break-all text-foreground">
                        {page.url}
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-foreground">
                        {page.overallScore >= 0 ? page.overallScore : "—"}
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-foreground">
                        {page.pageSpeedScore >= 0 ? page.pageSpeedScore : "N/A"}
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {page.status !== "success"
                          ? (page.error ?? "Audit failed")
                          : page.pageSpeedScore < 0
                            ? (page.psiError ?? "Speed not measured")
                            : checkValues.length > 0
                              ? `${passedCount}/${checkValues.length} checks pass`
                              : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
