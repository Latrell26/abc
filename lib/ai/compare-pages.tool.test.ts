import { describe, expect, it } from "vitest";
import { executeComparePages } from "./compare-pages.tool";
import type { AuditPageSummary } from "@/lib/audit-types";

const SAMPLE_PAGES: AuditPageSummary[] = [
  {
    url: "https://example.com/",
    status: "success",
    overallScore: 90,
    pageSpeedScore: 92,
    checks: {
      titleTag: "pass",
      metaDescription: "pass",
      headingStructure: "pass",
      altText: "pass",
      canonicalTag: "pass",
    },
  },
  {
    url: "https://example.com/about",
    status: "success",
    overallScore: 65,
    pageSpeedScore: -1,
    checks: {
      titleTag: "pass",
      metaDescription: "fail",
      headingStructure: "fail",
      altText: "partial",
      canonicalTag: "pass",
    },
  },
  {
    url: "https://example.com/broken",
    status: "failed",
    overallScore: -1,
    pageSpeedScore: -1,
  },
];

describe("executeComparePages", () => {
  it("ranks numeric pageSpeed best-first and sorts -1 last", () => {
    const out = executeComparePages({ metric: "pageSpeed" }, SAMPLE_PAGES);
    expect(out.skippedCount).toBe(1);
    expect(out.ranking.map((r) => r.url)).toEqual([
      "https://example.com/",
      "https://example.com/about",
    ]);
    expect(out.bestUrl).toBe("https://example.com/");
    expect(out.worstUrl).toBe("https://example.com/about");
  });

  it("ranks check metrics worst-first by issue weight", () => {
    const out = executeComparePages({ metric: "headingStructure" }, SAMPLE_PAGES);
    expect(out.ranking[0]?.url).toBe("https://example.com/about");
    expect(out.ranking[0]?.issues).toBe(2);
    expect(out.worstUrl).toBe("https://example.com/about");
    expect(out.bestUrl).toBe("https://example.com/");
  });

  it("throws when there are no successful pages to rank", () => {
    expect(() => executeComparePages({ metric: "score" }, [])).toThrow();
    expect(() =>
      executeComparePages({ metric: "score" }, [SAMPLE_PAGES[2]])
    ).toThrow();
  });
});
