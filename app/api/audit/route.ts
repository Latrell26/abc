import { parse } from "tldts";
import { fetchHTML, parseChecks } from "@/lib/scrape";
import { getPageSpeed } from "@/lib/psi";
import type { PageSpeedOptions, PsiResult } from "@/lib/psi";
import { assertSafePublicUrl, checkRateLimit, getClientIp } from "@/lib/security";

const MAX_PAGES = 1;

/**
 * Vercel's Hobby plan runs Fluid compute with a 300s ceiling (see
 * vercel.json `fluid: true` + `maxDuration: 300`); a single-page run needs
 * roughly 30-60s of sequential PSI lab time. This budget leaves ample
 * platform margin.
 */
const AUDIT_BUDGET_MS = 120000;

/** Absolute stop for the audit ~2s before the platform wall. */
const ABSOLUTE_CUTOFF_MS = 118000;

// Helpers

function getETLDPlus1(url: string): string {
  try {
    const parsed = parse(url);
    return parsed.domain || url;
  } catch {
    return url;
  }
}

function isSameRegistrableDomain(url: string, domainEtld: string): boolean {
  try {
    const clean = url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    const urlEtld = getETLDPlus1(clean);
    return urlEtld === domainEtld;
  } catch {
    return false;
  }
}

/** Ensures a URL has a protocol so fetch() accepts it. */
function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  return /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Trailing-slash-insensitive form, used for comparing URLs. */
function stripTrailingSlash(url: string): string {
  return url.replace(/\/$/, "");
}

/** Depth of a URL path — shallower pages (homepage, section fronts) first. */
function pathDepth(url: string): number {
  try {
    return new URL(normalizeUrl(url)).pathname.split("/").filter(Boolean).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

// Single-page audit

async function auditSinglePage(
  url: string,
  psiKey: string,
  opts?: {
    psi?: PageSpeedOptions;
    fetchTimeoutMs?: number;
  }
): Promise<{
  url: string;
  status: "success" | "failed";
  checks?: {
    titleTag?: { status: string; verdict: string };
    metaDescription?: { status: string; verdict: string };
    headingStructure?: { status: string; verdict: string; h1Count: number };
    altText?: { status: string; verdict: string };
    canonicalTag?: { status: string; verdict: string };
  };
  pageSpeedScore: number;
  overallScore: number;
  psiMetrics: Array<{ id: string; label: string; value: string; score: number }>;
  /** Why this page failed, e.g. "HTTP 403" or a fetch timeout message. */
  error?: string;
  /** Why PageSpeed returned no score for this page, if it didn't. */
  psiError?: string;
}> {
  // 0. SSRF check
  try {
    await assertSafePublicUrl(url);
  } catch (err) {
    return {
      url,
      status: "failed",
      pageSpeedScore: -1,
      overallScore: -1,
      psiMetrics: [
        { id: "fcp", label: "First Contentful Paint", value: "Error", score: 0 },
        { id: "lcp", label: "Largest Contentful Paint", value: "Error", score: 0 },
        { id: "tbt", label: "Total Blocking Time", value: "Error", score: 0 },
        { id: "cls", label: "Cumulative Layout Shift", value: "Error", score: 0 },
      ],
      error: err instanceof Error ? err.message : "Unsafe URL",
    };
  }

  // 1. Fetch HTML
  const htmlResult = await fetchHTML(url, opts?.fetchTimeoutMs);
  if (!htmlResult.success) {
    return {
      url,
      status: "failed",
      pageSpeedScore: -1,
      overallScore: -1,
      psiMetrics: [
        { id: "fcp", label: "First Contentful Paint", value: "Error", score: 0 },
        { id: "lcp", label: "Largest Contentful Paint", value: "Error", score: 0 },
        { id: "tbt", label: "Total Blocking Time", value: "Error", score: 0 },
        { id: "cls", label: "Cumulative Layout Shift", value: "Error", score: 0 },
      ],
      error: htmlResult.error ?? "Page fetch failed",
    };
  }

  // 2. Scrape basic checks using canonical parseChecks helper
  const parsed = parseChecks(htmlResult.html ?? "<html></html>");
  const titleCheck = parsed.titleTag ?? { status: "fail" as string, verdict: "No title tag found." };
  const metaCheck = parsed.metaDescription ?? { status: "fail" as string, verdict: "No meta description found." };
  const headCheck = parsed.headingStructure ?? {
    status: "fail" as string,
    verdict: "No <h1> tag found.",
    h1Count: 0,
  };
  const altCheck = parsed.altText ?? { status: "partial" as string, verdict: "No images found." };
  const canonCheck = parsed.canonicalTag ?? { status: "fail" as string, verdict: "No canonical tag found." };

  // 3. PageSpeed (getPageSpeed never throws — it returns -1 scores on failure).
  const psiData: PsiResult = await getPageSpeed(url, psiKey, opts?.psi);

  // Per-page overall: prefer the PSI score when available, otherwise derive
  // it from this page's own technical checks so the number always reflects
  // real findings — never a fabricated placeholder.
  const pageCheckStatuses = [
    titleCheck.status,
    metaCheck.status,
    headCheck.status,
    altCheck.status,
    canonCheck.status,
  ];
  const pagePassedCount = pageCheckStatuses.filter((s) => s === "pass").length;
  const overallScore =
    psiData.overallScore >= 0
      ? psiData.overallScore
      : Math.round((pagePassedCount / pageCheckStatuses.length) * 100);

  return {
    url,
    status: "success",
    checks: {
      titleTag: { status: titleCheck.status, verdict: titleCheck.verdict },
      metaDescription: { status: metaCheck.status, verdict: metaCheck.verdict },
      headingStructure: {
        status: headCheck.status,
        verdict: headCheck.verdict,
        h1Count: headCheck.h1Count,
      },
      altText: { status: altCheck.status, verdict: altCheck.verdict },
      canonicalTag: { status: canonCheck.status, verdict: canonCheck.verdict },
    },
    pageSpeedScore: psiData.pageSpeedScore,
    overallScore,
    psiMetrics: psiData.psiMetrics,
    psiError: psiData.error,
  };
}

// Main API handler

export async function POST(req: Request) {
  const startedAt = Date.now();
  const ip = getClientIp(req);
  const rate = checkRateLimit(`audit:${ip}`, 5, 60_000);
  if (!rate.allowed) {
    return Response.json(
      { error: "Too many audit requests. Please wait a minute before running another audit." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    let body: { domain: string; psiKey?: string } = { domain: "", psiKey: "" };
    let parseError: Error | null = null;
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === "object") {
        body = { ...body, ...parsed };
      }
    } catch (err) {
      parseError = err instanceof Error ? err : new Error("Invalid JSON body");
    }
    const { domain, psiKey } = body;

    if (!domain || typeof domain !== "string" || domain.trim() === "") {
      const message = parseError
        ? `Invalid request body: ${parseError.message}`
        : "Domain is required (missing or empty 'domain' field)";
      return Response.json({ error: message }, { status: 400 });
    }

    // Normalize what the user typed
    const submittedUrl = stripTrailingSlash(normalizeUrl(domain));

    // SSRF check
    let origin: string;
    try {
      const safeUrl = await assertSafePublicUrl(submittedUrl);
      origin = safeUrl.origin;
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Invalid domain or URL." },
        { status: 400 }
      );
    }
    const domainUrl = origin;

    // The URL the user typed is audited first.
    // No discovery needed - just audit the submitted URL.
    const effectivePsiKey = psiKey || process.env.GOOGLE_PAGESPEED_API_KEY || "";

    const deadline = startedAt + AUDIT_BUDGET_MS;

    // Single page audit (no batching needed for single page)
    if (Date.now() - startedAt >= ABSOLUTE_CUTOFF_MS) {
      return Response.json({
        success: false,
        error: "Skipped: Vercel function time limit reached.",
      });
    }

    const result = await auditSinglePage(submittedUrl, effectivePsiKey, {
      fetchTimeoutMs: 12000,
    });

    // Aggregate counts — one entry per individual check so the
    // pass rate stays within 0–100%.
    let totalChecks = 0;
    let passedChecks = 0;
    let failedChecks = 0;
    let partialChecks = 0;

    if (result.checks) {
      const categories = [
        result.checks.titleTag,
        result.checks.metaDescription,
        result.checks.headingStructure,
        result.checks.altText,
        result.checks.canonicalTag,
      ];
      for (const category of categories) {
        if (!category) continue;
        totalChecks++;
        if (category.status === "pass") passedChecks++;
        else if (category.status === "fail") failedChecks++;
        else partialChecks++;
      }
    }

    // Site-wide score from real findings only.
    let siteWideScore: number;
    if (result.overallScore === -1) {
      siteWideScore = -1;
    } else {
      const checkPassRate = totalChecks > 0 ? passedChecks / totalChecks : 0.5;
      if (result.pageSpeedScore >= 0) {
        siteWideScore = Math.round(result.pageSpeedScore * 0.6 + checkPassRate * 100 * 0.4);
      } else {
        siteWideScore = Math.round(checkPassRate * 100);
      }
      if (siteWideScore > 100) siteWideScore = 100;
      if (siteWideScore < 0) siteWideScore = 0;
    }

    return Response.json({
      success: true,
      domain: domainUrl,
      totalPages: 1,
      pageResults: [
        {
          url: result.url,
          status: result.status,
          pageSpeedScore: result.pageSpeedScore,
          overallScore: result.overallScore,
          psiMetrics: result.psiMetrics,
          error: result.error,
          psiError: result.psiError,
          checks: result.checks,
        },
      ],
      overallScore: siteWideScore,
      aggregateChecks: {
        total: totalChecks,
        passed: passedChecks,
        failed: failedChecks,
        partial: partialChecks,
      },
      diagnostics: {
        discovery: "manual",
        discoveredCount: 1,
        auditedCount: result.status === "success" ? 1 : 0,
        failedCount: result.status === "failed" ? 1 : 0,
        durationMs: Date.now() - startedAt,
      },
    });
  } catch (error) {
    console.error("Audit API error:", error);
    return Response.json(
      { error: "Internal server error during audit." },
      { status: 500 }
    );
  }
}