import { parse } from "tldts";
import { load as loadCheerio } from "cheerio";
import { fetchHTML } from "@/lib/scrape";
import { getPageSpeed } from "@/lib/psi";
import type { PageSpeedOptions, PsiResult } from "@/lib/psi";

const MAX_PAGES = 10;

/**
 * Vercel's Hobby plan runs Fluid compute with a 300s ceiling (see
 * vercel.json `fluid: true` + `maxDuration: 300`); a 10-page run needs
 * roughly 60-180s of sequential PSI lab time at 3 concurrent. This budget
 * leaves ~10s of platform margin so the last in-flight batch can land —
 * remaining pages report with a reason instead of the whole run dying at
 * FUNCTION_INVOCATION_TIMEOUT.
 */
const AUDIT_BUDGET_MS = 290000;

/**
 * Absolute stop for the checks-only tail (~6s before the platform wall).
 * If even cheap scrapes can't finish by here, leftover pages are failed
 * with a reason rather than letting the platform kill the whole run.
 */
const ABSOLUTE_CUTOFF_MS = 294000;

// Belt and suspenders with vercel.json: the explicit export is what the
// App Router reliably honors for this route's function duration.
export const maxDuration = 300;

/** PSI-less placeholder metrics for pages that never reached PageSpeed. */
const ERROR_PSI_METRICS = [
  { id: "fcp", label: "First Contentful Paint", value: "Error", score: 0 },
  { id: "lcp", label: "Largest Contentful Paint", value: "Error", score: 0 },
  { id: "tbt", label: "Total Blocking Time", value: "Error", score: 0 },
  { id: "cls", label: "Cumulative Layout Shift", value: "Error", score: 0 },
];

type CheckStatus = "pass" | "fail" | "partial";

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

/**
 * Keeps full URLs intact (never strips the protocol), drops off-site
 * entries, and prioritizes shallower URLs up to MAX_PAGES.
 */
function prioritizeShallowUrls(urls: string[], domainEtld: string): string[] {
  return urls
    .map((u) => u.trim())
    .filter((u) => u.startsWith("http") && isSameRegistrableDomain(u, domainEtld))
    .sort((a, b) => pathDepth(a) - pathDepth(b))
    .slice(0, MAX_PAGES);
}

// Sitemap discovery

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function extractLocs(xml: string): string[] {
  const matches = xml.match(/<(?:\w+:)?loc\b[^>]*>[\s\S]*?<\/(?:\w+:)?loc>/gi);
  if (!matches) return [];
  return matches
    .map((m) =>
      m
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/<[^>]+>/g, "")
        .trim()
    )
    .filter((u) => u.startsWith("http"));
}

/**
 * Reads a sitemap. If it's a sitemap index (common on WordPress/Yoast),
 * follows up to 3 child sitemaps and returns the actual page URLs.
 */
async function collectSitemapUrls(sitemapUrl: string): Promise<string[]> {
  const xml = await fetchText(sitemapUrl);
  if (!xml) return [];

  const locs = extractLocs(xml);

  if (/<(?:\w+:)?sitemapindex/i.test(xml)) {
    const children = locs.slice(0, 3);
    const childResults = await Promise.all(
      children.map(async (childUrl) => {
        const childXml = await fetchText(childUrl);
        return childXml ? extractLocs(childXml) : [];
      })
    );
    return childResults.flat().filter((u) => !/\.xml(\?.*)?$/i.test(u));
  }

  return locs.filter((u) => !/\.xml(\?.*)?$/i.test(u));
}

async function fetchRobotsSitemap(origin: string): Promise<string | null> {
  const txt = await fetchText(`${origin}/robots.txt`);
  if (!txt) return null;
  const match = txt.match(/^\s*Sitemap:\s*(https?:\/\/\S+)/im);
  return match ? match[1].trim() : null;
}

async function discoverSitemapUrls(
  origin: string
): Promise<{ urls: string[]; source: "sitemap" | "robotsSitemap" | null }> {
  // 1. /sitemap.xml
  const direct = await collectSitemapUrls(`${origin}/sitemap.xml`);
  if (direct.length > 0) return { urls: direct, source: "sitemap" };

  // 2. Sitemap directive in robots.txt
  const robotsSitemap = await fetchRobotsSitemap(origin);
  if (robotsSitemap) {
    const fromRobots = await collectSitemapUrls(robotsSitemap);
    if (fromRobots.length > 0) return { urls: fromRobots, source: "robotsSitemap" };
  }

  return { urls: [], source: null };
}

// Single-page audit

async function auditSinglePage(
  url: string,
  psiKey: string,
  opts?: {
    psi?: PageSpeedOptions;
    fetchTimeoutMs?: number;
    /** Skip PageSpeed entirely (time-budget tail): fast scrape + checks,
        speed reports N/A with a reason instead of dropping the page. */
    skipPageSpeed?: boolean;
  }
): Promise<{
  url: string;
  status: "success" | "failed";
  checks?: {
    titleTag?: { status: CheckStatus; verdict: string };
    metaDescription?: { status: CheckStatus; verdict: string };
    headingStructure?: {
      status: CheckStatus;
      verdict: string;
      h1Count: number;
    };
    altText?: { status: CheckStatus; verdict: string };
    canonicalTag?: { status: CheckStatus; verdict: string };
  };
  pageSpeedScore: number;
  overallScore: number;
  psiMetrics: Array<{ id: string; label: string; value: string; score: number }>;
  /** Why this page failed, e.g. "HTTP 403" or a fetch timeout message. */
  error?: string;
  /** Why PageSpeed returned no score for this page, if it didn't. */
  psiError?: string;
}> {
  // 1. Fetch HTML
  const htmlResult = await fetchHTML(url, opts?.fetchTimeoutMs);
  if (!htmlResult.success) {
    return {
      url,
      status: "failed",
      pageSpeedScore: -1,
      overallScore: -1,
      psiMetrics: ERROR_PSI_METRICS.map((m) => ({ ...m })),
      error: htmlResult.error ?? "Page fetch failed",
    };
  }

  // 2. Scrape basic checks
  const $ = htmlResult.html ? loadCheerio(htmlResult.html) : loadCheerio("<html></html>");

  // Title tag
  const title =
    $("head > title").first().text() ||
    $("meta[property='og:title']").first().attr("content");
  let titleStatus: CheckStatus = "fail";
  let titleVerdict = "";
  if (title) {
    titleStatus = "pass";
    titleVerdict = `Title tag found: "${title}"`;
  } else {
    titleVerdict = "No title tag found.";
  }

  // Meta description
  const metaDesc = $("meta[name='description']").first().attr("content");
  let metaStatus: CheckStatus = "fail";
  let metaVerdict = "";
  if (metaDesc) {
    metaStatus = "pass";
    metaVerdict = `Meta description present (${metaDesc.length} chars)`;
  } else {
    metaVerdict = "No meta description found.";
  }

  // Heading structure
  const h1Count = $("h1").length;
  let headStatus: CheckStatus = "fail";
  let headVerdict = "";
  if (h1Count === 1) {
    headStatus = "pass";
    headVerdict = "Heading hierarchy is logical.";
  } else if (h1Count > 1) {
    headStatus = "partial";
    headVerdict = "Multiple H1 tags found.";
  } else {
    headVerdict = "No H1 tag found.";
  }

  // Alt text — count images genuinely missing an alt attribute.
  const imgCount = $("img").length;
  const imgsWithAlt = $("img[alt]").length;
  const imgsWithoutAlt = imgCount - imgsWithAlt;
  let altStatus: CheckStatus = "partial";
  let altVerdict = "";
  if (imgCount === 0) {
    altStatus = "partial";
    altVerdict = "No images found.";
  } else if (imgsWithoutAlt === 0) {
    altStatus = "pass";
    altVerdict = "All images have alt text.";
  } else {
    altStatus = "fail";
    altVerdict = `${imgsWithoutAlt} of ${imgCount} images missing alt text.`;
  }

  // Canonical tag
  const canonical =
    $("link[rel='canonical']").first().attr("href") ||
    $("head > link[rel='canonical']").first().attr("href");
  let canonStatus: CheckStatus = "fail";
  let canonVerdict = "";
  if (canonical) {
    canonStatus = "pass";
    canonVerdict = `Canonical tag found: ${canonical}`;
  } else {
    canonVerdict = "No canonical tag found.";
  }

  // 3. PageSpeed (getPageSpeed never throws — it returns -1 scores on failure).
  // In the time-budget tail it is skipped outright: the page still gets
  // its full technical checks + check-based score, and psiError says why.
  const psiData: PsiResult = opts?.skipPageSpeed
    ? {
        url,
        overallScore: -1,
        pageSpeedScore: -1,
        psiMetrics: ERROR_PSI_METRICS.map((m) => ({ ...m })),
        error:
          "PageSpeed skipped — the server time budget ran out; technical checks still completed.",
      }
    : await getPageSpeed(url, psiKey, opts?.psi);

  // Per-page overall: prefer the PSI score when available, otherwise derive
  // it from this page's own technical checks so the number always reflects
  // real findings — never a fabricated placeholder.
  const pageCheckStatuses = [titleStatus, metaStatus, headStatus, altStatus, canonStatus];
  const pagePassedCount = pageCheckStatuses.filter((s) => s === "pass").length;
  const overallScore =
    psiData.overallScore >= 0
      ? psiData.overallScore
      : Math.round((pagePassedCount / pageCheckStatuses.length) * 100);

  return {
    url,
    status: "success",
    checks: {
      titleTag: { status: titleStatus, verdict: titleVerdict },
      metaDescription: { status: metaStatus, verdict: metaVerdict },
      headingStructure: { status: headStatus, verdict: headVerdict, h1Count },
      altText: { status: altStatus, verdict: altVerdict },
      canonicalTag: { status: canonStatus, verdict: canonVerdict },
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
  try {
    let body: { domain?: string; manualUrls?: string[]; psiKey?: string } = {
      domain: "",
      manualUrls: [],
      psiKey: "",
    };
    let parseError: Error | null = null;
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === "object") {
        body = { ...body, ...parsed };
      }
    } catch (err) {
      parseError = err instanceof Error ? err : new Error("Invalid JSON body");
    }
    const { domain, manualUrls, psiKey } = body;

    if (!domain || typeof domain !== "string" || domain.trim() === "") {
      const message = parseError
        ? `Invalid request body: ${parseError.message}`
        : "Domain is required (missing or empty 'domain' field)";
      return Response.json({ error: message }, { status: 400 });
    }

    // Normalize what the user typed
    const submittedUrl = stripTrailingSlash(normalizeUrl(domain));
    const domainEtld = getETLDPlus1(submittedUrl.replace(/^https?:\/\//i, ""));

    let origin: string;
    try {
      origin = new URL(submittedUrl).origin;
    } catch {
      return Response.json({ error: "Invalid domain or URL." }, { status: 400 });
    }
    const domainUrl = origin;

    // Manual URLs only count when there's actually something in the array.
    // An empty array ([]) must fall through to automatic discovery.
    const cleanManual = Array.isArray(manualUrls)
      ? manualUrls.filter(
          (u): u is string => typeof u === "string" && u.trim() !== ""
        )
      : [];

    // Determine page URLs
    let pageUrls: string[] = [];
    let discovery: "manual" | "sitemap" | "robotsSitemap" | "fallback" = "fallback";

    if (cleanManual.length > 0) {
      // Validate all manual URLs share same registrable domain
      for (const url of cleanManual) {
        if (!isSameRegistrableDomain(url, domainEtld)) {
          return Response.json(
            { error: `URL "${url}" is not on the same site.` },
            { status: 400 }
          );
        }
      }
      pageUrls = cleanManual
        .filter((u) => /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/\S*)?$/i.test(u.trim()))
        .map((u) => normalizeUrl(u))
        .filter((u) => isSameRegistrableDomain(u, domainEtld));
      if (pageUrls.length > 0) discovery = "manual";
    }

    // Automatic discovery runs when no manual URLs were given, or none of
    // them were usable: sitemap.xml → robots.txt sitemap → submitted URL.
    if (pageUrls.length === 0) {
      const found = await discoverSitemapUrls(origin);
      if (found.urls.length > 0 && found.source) {
        pageUrls = prioritizeShallowUrls(found.urls, domainEtld);
        if (pageUrls.length > 0) discovery = found.source;
      }

      // Fallback: audit just the page the user submitted
      if (pageUrls.length === 0) {
        pageUrls = [submittedUrl];
        discovery = "fallback";
      }
    }

    // The URL the user actually typed is audited first. Automatic
    // discovery orders by path depth, so a deep submitted page would
    // otherwise sit at the tail — exactly where a budget trim lands.
    // If it isn't in the discovered list at all, it's added. Manual-order
    // audits keep the user's order.
    if (discovery !== "manual") {
      const urlKey = (u: string) =>
        u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();
      const submittedIdx = pageUrls.findIndex(
        (u) => urlKey(u) === urlKey(submittedUrl)
      );
      if (submittedIdx > 0) {
        const [submitted] = pageUrls.splice(submittedIdx, 1);
        pageUrls.unshift(submitted);
      } else if (submittedIdx === -1) {
        pageUrls.unshift(submittedUrl);
      }
    }

    // Cap at 10 pages
    pageUrls = pageUrls.slice(0, MAX_PAGES);

    if (pageUrls.length === 0) {
      return Response.json({ error: "No pages discovered for audit." }, { status: 400 });
    }

    // Audit pages in batches of 3 (respecting PSI rate limits)
    const results: Array<{
      url: string;
      status: "success" | "failed";
      pageSpeedScore: number;
      overallScore: number;
      psiMetrics: Array<{ id: string; label: string; value: string; score: number }>;
      error?: string;
      psiError?: string;
      checks?: {
        titleTag?: { status: string; verdict: string };
        metaDescription?: { status: string; verdict: string };
        headingStructure?: { status: string; verdict: string; h1Count: number };
        altText?: { status: string; verdict: string };
        canonicalTag?: { status: string; verdict: string };
      };
    }> = [];

    let totalChecks = 0;
    let passedChecks = 0;
    let failedChecks = 0;
    let partialChecks = 0;

    const effectivePsiKey = psiKey || process.env.GOOGLE_PAGESPEED_API_KEY || "";
    const deadline = startedAt + AUDIT_BUDGET_MS;

    for (let i = 0; i < pageUrls.length; i += 3) {
      // Absolute stop (~6s before the platform wall at 300s): even cheap
      // scrapes must not risk a platform kill, which would surface as a
      // generic total failure and lose all finished pages. Anything still
      // pending reports as failed with the real reason.
      if (Date.now() - startedAt >= ABSOLUTE_CUTOFF_MS) {
        for (const url of pageUrls.slice(i)) {
          results.push({
            url,
            status: "failed",
            pageSpeedScore: -1,
            overallScore: -1,
            psiMetrics: ERROR_PSI_METRICS.map((m) => ({ ...m })),
            error: "Skipped: Vercel function time limit reached.",
          });
        }
        break;
      }

      // Rolling per-batch cap: the current batch may spend everything above
      // a cheap floor reserved for the batches still left, so one slow page
      // can take up to ~2 minutes early in the run while the total can never
      // exceed the 290s budget. Fast pages finish far under the cap.
      const timeLeftMs = deadline - Date.now();
      const batchesLeft = Math.ceil((pageUrls.length - i) / 3);
      const capMs = Math.max(
        8000,
        Math.min(120000, timeLeftMs - batchesLeft * 15000)
      );

      // Running on the budget tail: PageSpeed is too slow for what's left,
      // so the rest is audited checks-only (cheap scrapes) — every page
      // still reports, with speed N/A + the reason.
      const checksOnly = timeLeftMs <= 12000;
      // One backoff retry for fast failures (429/5xx) only while time is
      // plentiful; late batches fail fast so the run stays quick.
      const psiOpts: PageSpeedOptions = {
        timeoutMs: capMs,
        retries: timeLeftMs > 120000 ? 1 : 0,
      };
      const fetchTimeoutMs = checksOnly
        ? 5000
        : timeLeftMs > 45000
          ? undefined
          : Math.max(5000, Math.min(12000, timeLeftMs - 3000));

      const batch = pageUrls.slice(i, i + 3);

      await Promise.all(
        batch.map((url) =>
          auditSinglePage(url, effectivePsiKey, {
            psi: psiOpts,
            fetchTimeoutMs,
            skipPageSpeed: checksOnly,
          }).then((result) => {
            results.push({
              url: result.url,
              status: result.status,
              pageSpeedScore: result.pageSpeedScore,
              overallScore: result.overallScore,
              psiMetrics: result.psiMetrics,
              error: result.error,
              psiError: result.psiError,
              checks: result.checks,
            });

            // Aggregate counts — one entry per individual check so the
            // pass rate stays within 0–100%.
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
          })
        )
      );
    }

    // Site-wide score from real findings only. -1 when nothing succeeded
    // (drives the dashboard's total-failure state); otherwise PSI average
    // blended with the check pass rate, or the pass rate alone when PSI
    // returned no usable scores.
    const successfulResults = results.filter((r) => r.status === "success");
    let siteWideScore: number;
    if (successfulResults.length === 0) {
      siteWideScore = -1;
    } else {
      const usablePsScores = successfulResults
        .map((r) => r.pageSpeedScore)
        .filter((score) => score >= 0);
      const checkPassRate = totalChecks > 0 ? passedChecks / totalChecks : 0.5;
      if (usablePsScores.length > 0) {
        const avgPSScore =
          usablePsScores.reduce((sum, s) => sum + s, 0) / usablePsScores.length;
        siteWideScore = Math.round(avgPSScore * 0.6 + checkPassRate * 100 * 0.4);
      } else {
        siteWideScore = Math.round(checkPassRate * 100);
      }
      if (siteWideScore > 100) siteWideScore = 100;
      if (siteWideScore < 0) siteWideScore = 0;
    }

    return Response.json({
      success: true,
      domain: domainUrl,
      totalPages: results.length,
      pageResults: results,
      overallScore: siteWideScore,
      aggregateChecks: {
        total: totalChecks,
        passed: passedChecks,
        failed: failedChecks,
        partial: partialChecks,
      },
      // Telemetry for the dashboard's failure messaging — no sensitive
      // data, just how the audit was discovered and how it ended.
      diagnostics: {
        discovery,
        discoveredCount: pageUrls.length,
        auditedCount: successfulResults.length,
        failedCount: results.length - successfulResults.length,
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