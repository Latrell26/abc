import type {
  AuditCheck,
  AuditPageSummary,
  AuditResult,
  CheckId,
  CheckStatus,
  PsiMetric,
  Recommendation,
} from "@/lib/audit-types";

/**
 * Bridge between the real audit API (`POST /api/audit`) and the dashboard UI.
 *
 * The API returns per-page results; the UI renders a single flattened
 * `AuditResult`. This module maps one shape to the other and persists the
 * mapped result in `sessionStorage` so it survives the
 * `/audit/loading` → `/results` navigation without a database
 * (SPEC.md: no persistence in MVP).
 */

/** Domain the cached chat conversation belongs to. */
export const CHAT_DOMAIN_KEY = "seo-audit-chat-domain";

/** Raw per-page result as returned by `POST /api/audit`. */
export interface ApiPageResult {
  url: string;
  status: "success" | "failed";
  pageSpeedScore: number;
  overallScore: number;
  psiMetrics: PsiMetric[];
  error?: string;
  psiError?: string;
  checks?: {
    titleTag?: { status: string; verdict: string };
    metaDescription?: { status: string; verdict: string };
    headingStructure?: { status: string; verdict: string; h1Count?: number };
    altText?: { status: string; verdict: string };
    canonicalTag?: { status: string; verdict: string };
  };
}

/** Raw top-level response from `POST /api/audit`. */
export interface ApiAuditResponse {
  success: boolean;
  domain: string;
  totalPages: number;
  pageResults: ApiPageResult[];
  overallScore: number;
  aggregateChecks: {
    total: number;
    passed: number;
    failed: number;
    partial: number;
  };
  diagnostics?: {
    discovery: string;
    discoveredCount: number;
    auditedCount: number;
    failedCount: number;
    durationMs: number;
  };
}

const CHECK_LABELS: Record<string, string> = {
  titleTag: "Title tag",
  metaDescription: "Meta description",
  headingStructure: "Heading structure",
  altText: "Image alt text",
  canonicalTag: "Canonical tag",
};

function asStatus(value: unknown): CheckStatus {
  return value === "pass" || value === "partial" || value === "fail"
    ? value
    : "partial";
}

function errorPsiMetrics(): PsiMetric[] {
  return [
    { id: "fcp", label: "First Contentful Paint", value: "Error", score: 0 },
    { id: "lcp", label: "Largest Contentful Paint", value: "Error", score: 0 },
    { id: "tbt", label: "Total Blocking Time", value: "Error", score: 0 },
    { id: "cls", label: "Cumulative Layout Shift", value: "Error", score: 0 },
  ];
}

/**
 * Derives an ordered fix-list from check outcomes.
 * Fails become high priority, partials become medium.
 */
export function recommendationsFromChecks(checks: AuditCheck[]): Recommendation[] {
  const recs: Recommendation[] = [];
  for (const check of checks) {
    if (check.status === "pass") continue;
    recs.push({
      id: `${check.id}-fix`,
      severity: check.status === "fail" ? "high" : "medium",
      title: `Fix: ${check.label}`,
      body: check.verdict,
      action:
        check.details.length > 0
          ? check.details[0]
          : `Review the ${check.label.toLowerCase()} on the audited page.`,
    });
  }
  return recs;
}

/**
 * Flattens the API response into the single `AuditResult`
 * shape the dashboard renders. Since we now always audit a single page,
 * the mapping is straightforward.
 */
export function mapApiResponseToAuditResult(
  api: ApiAuditResponse
): AuditResult {
  const pageResult = api.pageResults[0] || { status: "failed" };

  // If the single page failed, surface the dashboard's total-failure UI
  // instead of an empty report.
  if (api.overallScore === -1 || pageResult.status === "failed") {
    return failureAuditResult(api.domain, pageResult.error);
  }

  const checkIds = [
    "titleTag",
    "metaDescription",
    "headingStructure",
    "altText",
    "canonicalTag",
  ] as const satisfies readonly CheckId[];

  const checks = checkIds.map((id) => {
    const raw = pageResult.checks?.[id];
    if (!raw) {
      return {
        id,
        label: CHECK_LABELS[id],
        status: "partial",
        verdict: "Not enough data to evaluate this check.",
        details: [],
      };
    }

    return {
      id,
      label: CHECK_LABELS[id],
      status: asStatus(raw.status),
      verdict: raw.verdict,
      details: [],
    };
  }) as AuditCheck[];

  const pagePassedCount = checks.filter((c) => c.status === "pass").length;
  const totalChecks = checks.length;

  const status: CheckStatus = pagePassedCount > 0 && pagePassedCount === totalChecks
    ? "pass"
    : pagePassedCount > 0
      ? "partial"
      : "fail";

  const badCount = checks.filter((c) => c.status !== "pass").length;
  const pageWord = totalChecks === 1 ? "check" : "checks";
  const verdict =
    status === "pass"
      ? `Passed on all ${totalChecks} ${pageWord}.`
      : `${badCount} of ${totalChecks} ${pageWord} need${badCount === 1 ? "s" : ""} attention — see details.`;

  const scores = pageResult.pageSpeedScore >= 0
    ? [pageResult.pageSpeedScore]
    : [];
  const pageSpeedScore =
    scores.length > 0
      ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)
      : -1;

  // When no page produced a speed score, surface the per-page PageSpeed reason
  // so the dashboard can say *why* (-1 alone reads like a bug).
  const psiErrors = pageResult.psiError ? [pageResult.psiError] : [];
  const pageSpeedError =
    pageSpeedScore === -1 && psiErrors.length > 0
      ? psiErrors[0]
      : undefined;

  const psiMetrics =
    pageResult.psiMetrics && pageResult.psiMetrics.length > 0
      ? pageResult.psiMetrics
      : errorPsiMetrics();

  return {
    url: api.domain,
    overallScore: api.overallScore,
    pageSpeedScore,
    pageSpeedError,
    checks,
    psiMetrics,
    // The live AI summary is generated by the chat panel; keep the
    // static field empty so nothing stale is rendered.
    aiSummary: "",
    recommendations: recommendationsFromChecks(checks),
    totalPages: 1,
    // Per-page breakdown for the `comparePages` AI tool — built from the
    // raw API pages before they are flattened into `checks` above.
    pages: [{
      url: pageResult.url,
      status: pageResult.status,
      overallScore: pageResult.overallScore,
      pageSpeedScore: pageResult.pageSpeedScore,
      checks: pageResult.checks
        ? {
            titleTag: asStatus(pageResult.checks.titleTag?.status),
            metaDescription: asStatus(pageResult.checks.metaDescription?.status),
            headingStructure: asStatus(pageResult.checks.headingStructure?.status),
            altText: asStatus(pageResult.checks.altText?.status),
            canonicalTag: asStatus(pageResult.checks.canonicalTag?.status),
          }
        : {},
      error: pageResult.error,
      psiError: pageResult.psiError,
    }],
  };
}

/** Builds the stored value for a total pipeline failure (triggers the error UI). */
export function failureAuditResult(domain: string, reason?: string): AuditResult {
  return {
    url: domain,
    overallScore: -1,
    pageSpeedScore: -1,
    checks: [],
    psiMetrics: errorPsiMetrics(),
    aiSummary: "",
    recommendations: [],
    totalPages: 0,
    // The actual cause (HTTP status, timeout, network error) — shown on
    // the failure screen instead of the generic copy.
    failureReason: reason,
    // No per-page data on total failure — `comparePages` takes its
    // designed error path instead of ranking nothing.
    pages: [],
  };
}

export function saveAuditResult(audit: AuditResult): void {
  try {
    sessionStorage.setItem("seo-audit-result", JSON.stringify(audit));
  } catch {
    // Storage may be unavailable (private mode, quota); the UI falls
    // back to mock data in that case.
  } finally {
    // notifyAuditListeners(); // removed for single-page simplification
  }
}

/** Chat conversation cache key — tagged with CHAT_DOMAIN_KEY below. */
export const CHAT_STORAGE_KEY = "seo-audit-chat";

/**
 * Clears every audit-related sessionStorage entry (result + chat cache).
 * Called when the user starts a new audit from home so a previous run can
 * never leak into the new one — the loading screen always starts blank.
 */
export function clearAuditStorage(): void {
  try {
    sessionStorage.removeItem("seo-audit-result");
    sessionStorage.removeItem(CHAT_STORAGE_KEY);
    sessionStorage.removeItem(CHAT_DOMAIN_KEY);
  } catch {
    // Storage may be unavailable; nothing to clear.
  } finally {
    // notifyAuditListeners(); // removed for single-page simplification
  }
}

// --- Reactive snapshot for useSyncExternalStore ---------------------------
// Lets pages render the stored audit synchronously on first paint (no
// skeleton flash on client-side navigation) while staying correct across
// SSR/hydration (server snapshot is always undefined).
// The snapshot is cached by raw string so the reference stays stable
// between renders — returning a fresh object each call would loop.

type AuditListener = () => void;

const auditListeners = new Set<AuditListener>();
let cachedRaw: string | null | undefined;
let cachedValue: AuditResult | null = null;

function notifyAuditListeners(): void {
  for (const listener of auditListeners) {
    try {
      listener();
    } catch {
      // A failing listener must never break storage writes.
    }
  }
}

function handleCrossTabEvent(event: StorageEvent): void {
  if (event.key === "seo-audit-result") {
    cachedRaw = undefined;
    notifyAuditListeners();
  }
}

export function subscribeAuditStorage(listener: AuditListener): () => void {
  auditListeners.add(listener);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleCrossTabEvent);
  }
  return () => {
    auditListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleCrossTabEvent);
    }
  };
}

/**
 * Reads the stored audit synchronously. Returns `undefined` on the server
 * (loading) and a referentially stable value on the client.
 */
/**
 * Reads the stored audit synchronously. Returns `null` if no audit
 * result is stored (empty state, chat hidden), or the stored AuditResult.
 */
export function loadAuditResult(): AuditResult | null {
  try {
    const raw = sessionStorage.getItem("seo-audit-result");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getAuditSnapshot(): AuditResult | null | undefined {
  if (typeof window === "undefined") return undefined;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem("seo-audit-result");
  } catch {
    return null;
  }
  if (cachedRaw === undefined || raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = raw ? JSON.parse(raw) : null;
  }
  return cachedValue;
}