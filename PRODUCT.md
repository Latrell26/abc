# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Small-business owners and non-technical site owners who want to understand—in plain language—what is hurting their website's SEO across its main pages and what to do next, without wading through raw technical jargon.

## Product Purpose

An AI-powered multi-page SEO audit dashboard (`SEO Audit Dashboard`) that discovers up to 10 pages on a submitted domain (or accepts up to 10 manually entered same-domain URLs), audits each page deterministically for technical SEO health and page speed, and pairs the visual breakdown with a streaming plain-language AI summary and interactive Q&A.

## Positioning

Unlike conventional SEO tools that dump raw pass/fail tables and technical jargon one URL at a time, SEO Audit Dashboard aggregates findings across a site's key pages, computes a reproducible rule-based 0–100 score immediately, and streams plain-language explanations and site-wide prioritization alongside a structured `comparePages` tool for follow-up comparisons.

## Operating Context

- **Core flow:** Home (`/`) domain or manual-URL submission → Audit flow (`/dashboard/audits/[id]`) with Loading, Dashboard/overview + streaming AI summary chat, Total-failure, and Error states → Per-page detail (`/dashboard/audits/[id]/pages/[pageId]`).
- **Discovery & checks:** Discovers up to 10 shallower URLs via `sitemap.xml` → `robots.txt` `Sitemap:` directive → single-page fallback (with manual URL override capped at 10 same-registrable-domain URLs). Audits title tags, meta descriptions, heading structure, alt text, canonical tags, site-level `robots.txt`/`sitemap.xml` presence, and Google PageSpeed Insights scores.
- **Session model:** Ephemeral MVP with no database or user accounts; audit findings live in client-side memory for the active session and are sent with chat requests to ground the AI summary and `comparePages` tool.

## Capabilities and Constraints

- **Deterministic scoring:** Per-page and site-wide 0–100 scores are rule-based in code so the dashboard renders as soon as page audits finish, independent of AI latency or AI quota errors.
- **Bounded execution:** Max 10 pages per run, batched 3 at a time within Vercel Fluid compute's ~300s Hobby ceiling (~290s route budget). If the time budget runs out, remaining pages report checks-only (`N/A` speed + reason).
- **Static HTML & API limits:** Cheerio parses static HTML only (no JS execution for client-rendered content). Subject to Google PageSpeed Insights and free-tier Gemini API rate limits; partial or AI failures degrade gracefully with clear retry states.
- **Deferred (Post-MVP):** User accounts, audit history/persistence (Supabase), full-site crawling, caching, competitor comparison, and PDF export.

## Brand Commitments

- **Name:** `SEO Audit Dashboard` (standalone product; built as a FlyRank AI internship capstone, with FlyRank AI attribution kept as background context rather than a binding product brand).
- **Voice:** Plain-language, jargon-free, actionable, and honest about partial results or failures.

## Evidence on Hand

- Product specification and technical constraints in `SPEC.md`.
- Feature overview, `comparePages` tool contract, and deployment notes in `README.md`.
- Implemented Next.js App Router pages and components in `app/` and `components/`.
- No real customer testimonials, benchmarks, or case studies on hand; future copy must not fabricate them.

## Product Principles

1. **Plain language over jargon:** Explain what an issue means for the site owner and how to fix it, never just raw pass/fail codes.
2. **Deterministic truth first, AI second:** Scores and charts are computed deterministically and appear immediately; AI summarizes and answers follow-ups without blocking or altering scores.
3. **Honest degradation:** Single-page fallbacks, speed timeouts, partial page failures, and AI/PSI quota errors are surfaced transparently with clear next steps rather than hidden behind empty charts.
4. **Bounded and focused:** Prioritize the site's core pages (10-page cap, shallowest URLs first) so non-technical owners get actionable answers in one session without setup or accounts.

## Accessibility & Inclusion

- Target **WCAG 2.2 AA** conformance (aligned with the repository's `accessibility-engineering` skill).
