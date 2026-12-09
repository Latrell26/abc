"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import {
  failureAuditResult,
  mapApiResponseToAuditResult,
  saveAuditResult,
  type ApiAuditResponse,
} from "@/lib/audit-storage";

const STEP_DURATION_MS = 1200;
const SUB_MESSAGE_INTERVAL_S = 3;
const TIP_INTERVAL_S = 6;

/** Stage descriptors — what the pipeline is actually doing, not promises. */
const SUB_MESSAGES: Record<number, string[]> = {
  0: [
    "Discovering pages in your sitemap…",
    "Reading robots.txt…",
    "Fetching page HTML…",
  ],
  1: [
    "Checking title tags…",
    "Auditing heading structure…",
    "Reviewing image alt text…",
  ],
  2: [
    "Contacting PageSpeed Insights…",
    "Measuring Core Web Vitals…",
    "Scoring mobile performance…",
  ],
  3: [
    "Compiling findings…",
    "Ranking fixes by impact…",
    "Preparing your report…",
  ],
};

/** Shown after the checklist finishes while the API is still running. */
const WAITING_MESSAGES = [
  "Still fetching live speed data…",
  "PageSpeed can take a little while…",
  "Almost there — thanks for waiting…",
];

/** Educational rotation — gives the wait a purpose. */
const TIPS = [
  "Page titles work best between 30–60 characters, so they display fully in search results.",
  "Meta descriptions don't boost rankings, but a good one earns more clicks — aim for 120–158 characters.",
  "One <h1> per page helps search engines understand your main topic.",
  "Descriptive image alt text helps both screen readers and image search.",
  "A self-referencing canonical tag protects you from duplicate-content issues.",
  "Google rates Largest Contentful Paint under 2.5 seconds as “good”.",
];

function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function StepProgress({
  steps,
  domain,
}: {
  steps: string[];
  domain?: string;
}) {
  const router = useRouter();
  const [completed, setCompleted] = useState(0);
  const [tick, setTick] = useState(0);
  const [auditFinished, setAuditFinished] = useState<boolean>(() => !domain);
  const redirectedRef = useRef(false);

// Kick off the real audit the moment the loading screen mounts.
  // The visual steps keep animating on timers so the user sees
  // progress; the redirect waits for BOTH the animation and the API.
  useEffect(() => {
    if (!domain || domain.trim() === "") {
      return;
    }
    // Basic URL format validation before calling API
    const URL_PATTERN = /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(:\d{1,5})?(\/\S*)?$/i;
    const trimmedDomain = domain.trim();
    if (!URL_PATTERN.test(trimmedDomain)) {
      console.warn("StepProgress: Invalid domain format", trimmedDomain);
      saveAuditResult(failureAuditResult(trimmedDomain, "Invalid URL format"));
      setTimeout(() => setAuditFinished(true), 0);
      return;
    }
    // Narrowed to string so the async closure below type-checks.
    const targetDomain: string = trimmedDomain;
    let cancelled = false;

    async function runAudit() {
      try {
        const res = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domain: targetDomain }),
        });
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(`Audit request failed: HTTP ${res.status} - ${errorData.error || "Unknown error"}`);
        }
        const data = (await res.json()) as ApiAuditResponse;
        if (!data.success) throw new Error("Audit returned an error");
        if (!cancelled) saveAuditResult(mapApiResponseToAuditResult(data));
      } catch (err) {
        // Preserve the actual cause (HTTP status, timeout, network error)
        // so the results page can explain the failure instead of guessing.
        const reason =
          err instanceof Error ? err.message : "Audit request failed";
        if (!cancelled) saveAuditResult(failureAuditResult(targetDomain, reason));
      } finally {
        if (!cancelled) setAuditFinished(true);
      }
    }

    void runAudit();
    return () => {
      cancelled = true;
    };
  }, [domain]);

  useEffect(() => {
    if (completed >= steps.length) return;

    const timer = setTimeout(() => {
      setCompleted((count) => count + 1);
    }, STEP_DURATION_MS);

    return () => clearTimeout(timer);
  }, [completed, steps.length]);

  // 1s heartbeat drives the elapsed timer, sub-status rotation, and tips.
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Redirect once the animation AND the audit are both done. Because
  // auditFinished is state, this re-runs the moment the API resolves —
  // no polling needed.
  useEffect(() => {
    if (completed >= steps.length && auditFinished && !redirectedRef.current) {
      redirectedRef.current = true;
      const timer = setTimeout(() => {
        router.replace("/results");
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [completed, steps.length, auditFinished, router]);

  const percent = Math.round((completed / steps.length) * 100);
  const isWaiting = completed >= steps.length && !auditFinished;
  const isDone = completed >= steps.length && auditFinished;
  const activeStep = completed < steps.length ? steps[completed] : null;

  const headline = isDone
    ? "Done — opening your report"
    : isWaiting
      ? "Still working — fetching live data"
      : (activeStep ?? "Working…");

  const messagePool = isDone
    ? ["Wrapping up…"]
    : isWaiting
      ? WAITING_MESSAGES
      : (SUB_MESSAGES[completed] ?? []);
  const subMessage =
    messagePool.length > 0
      ? messagePool[Math.floor(tick / SUB_MESSAGE_INTERVAL_S) % messagePool.length]
      : null;

  const tip = TIPS[Math.floor(tick / TIP_INTERVAL_S) % TIPS.length];

  return (
    <div className="w-full max-w-xl">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            {isDone ? (
              <span
                aria-hidden="true"
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-success-bg text-success"
              >
                <Check className="size-3.5" />
              </span>
            ) : (
              <Loader2
                aria-hidden="true"
                className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none"
              />
            )}
            <p
              aria-live="polite"
              className="text-base font-semibold text-foreground sm:text-lg"
            >
              {headline}
            </p>
          </div>
          <p className="mt-1 min-h-[2.5rem] pl-7 text-sm text-muted-foreground">
            {subMessage ? (
              <span
                key={subMessage}
                className="motion-safe:animate-in motion-safe:fade-in-0"
              >
                {subMessage}
              </span>
            ) : null}
          </p>
        </div>
        <p
          className="shrink-0 pt-0.5 text-sm font-medium tabular-nums text-muted-foreground"
          title="Time elapsed"
        >
          {formatElapsed(tick)}
        </p>
      </div>

      <div
        role="progressbar"
        aria-label="Audit progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={completed}
        aria-valuetext={`${completed} of ${steps.length} stages complete — ${headline}`}
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>

      <ol className="mt-6 divide-y divide-border border-y border-border">
        {steps.map((step, index) => {
          const isStepDone = index < completed;
          const isActive = index === completed && !isDone;
          return (
            <li
              key={step}
              aria-current={isActive ? "step" : undefined}
              className="flex items-center justify-between gap-3 py-3.5"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={[
                    "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors duration-200",
                    isStepDone
                      ? "bg-success-bg text-success"
                      : isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  ].join(" ")}
                >
                  {isStepDone ? (
                    <Check className="size-3.5" />
                  ) : isActive ? (
                    <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={[
                    "text-sm font-medium transition-colors duration-200",
                    isActive
                      ? "text-foreground"
                      : "text-muted-foreground",
                  ].join(" ")}
                >
                  {step}
                </span>
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                {isStepDone ? "Done" : isActive ? "In progress" : "Queued"}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 border-l-2 border-primary/40 pl-3.5">
        <p className="text-xs font-semibold text-foreground">Good to know</p>
        <p
          key={tip}
          className="mt-1 min-h-[2.5rem] text-sm text-muted-foreground motion-safe:animate-in motion-safe:fade-in-0"
        >
          {tip}
        </p>
      </div>
    </div>
  );
}
