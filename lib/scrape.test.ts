import { describe, expect, it } from "vitest";
import { parseChecks } from "./scrape";

describe("parseChecks", () => {
  it("passes all five checks on well-formed HTML", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Example Bakery — Fresh Bread</title>
          <meta name="description" content="Freshly baked sourdough every morning in downtown." />
          <link rel="canonical" href="https://example.com/" />
        </head>
        <body>
          <h1>Example Bakery</h1>
          <h2>Menu</h2>
          <img src="/bread.jpg" alt="Sourdough loaf" />
        </body>
      </html>
    `;

    const res = parseChecks(html);
    expect(res.titleTag?.status).toBe("pass");
    expect(res.metaDescription?.status).toBe("pass");
    expect(res.headingStructure?.status).toBe("pass");
    expect(res.headingStructure?.h1Count).toBe(1);
    expect(res.altText?.status).toBe("pass");
    expect(res.canonicalTag?.status).toBe("pass");
  });

  it("flags missing title, meta, h1, canonical, and missing alt attributes", () => {
    const html = `
      <html>
        <head></head>
        <body>
          <img src="/hero.png" />
        </body>
      </html>
    `;

    const res = parseChecks(html);
    expect(res.titleTag?.status).toBe("fail");
    expect(res.metaDescription?.status).toBe("fail");
    expect(res.headingStructure?.status).toBe("fail");
    expect(res.altText?.status).toBe("fail");
    expect(res.canonicalTag?.status).toBe("fail");
  });

  it("marks multiple H1 tags as partial", () => {
    const html = `
      <html>
        <head><title>Test</title></head>
        <body>
          <h1>First</h1>
          <h1>Second</h1>
        </body>
      </html>
    `;

    const res = parseChecks(html);
    expect(res.headingStructure?.status).toBe("partial");
    expect(res.headingStructure?.h1Count).toBe(2);
    expect(res.headingStructure?.hasMultipleH1).toBe(true);
    expect(res.altText?.status).toBe("partial");
  });
});
