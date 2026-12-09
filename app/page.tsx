import type { Metadata } from "next";
import {
  CheckCircle2,
  AlertTriangle,
  Tag,
  Heading1,
  Image,
  Link2,
  Map,
  Zap,
} from "lucide-react";
import { AuditForm } from "@/components/audit-form";

export const metadata: Metadata = {
  title: "SEO Audit Dashboard",
  description: "Audit any website's SEO health and get plain-language fixes.",
};

const steps = [
  {
    step: "1",
    title: "Scan up to 10 pages",
    text: "We read your sitemap and crawl your core pages for search visibility and mobile speed blockers.",
  },
  {
    step: "2",
    title: "Deterministic 0–100 score",
    text: "Rule-based technical checks and Google PageSpeed Insights combine into a reproducible score.",
  },
  {
    step: "3",
    title: "Plain-language action plan",
    text: "An AI assistant explains what each issue means for your business and answers follow-up questions.",
  },
];

const checks = [
  {
    icon: Tag,
    label: "Page titles & descriptions",
    detail: "How your pages appear in Google search results.",
  },
  {
    icon: Heading1,
    label: "Heading structure",
    detail: "Clear H1–H3 outline so visitors and search engines can skim.",
  },
  {
    icon: Image,
    label: "Image descriptions",
    detail: "Alt text that helps screen readers and Google understand photos.",
  },
  {
    icon: Link2,
    label: "Duplicate page signals",
    detail: "Canonical tags telling Google which version of a page to rank.",
  },
  {
    icon: Map,
    label: "Search engine access",
    detail: "robots.txt & sitemap checks confirming Google can index your site.",
  },
  {
    icon: Zap,
    label: "Mobile & desktop speed",
    detail: "Real load-time scoring via Google PageSpeed Insights.",
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-col gap-16 pb-12 sm:gap-20">
      <section className="grid w-full items-center gap-10 pt-4 sm:pt-8 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col items-start gap-5 lg:col-span-7">
          <h1 className="text-balance text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Audit your website&apos;s SEO in plain language
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Scan up to 10 key pages for technical SEO issues and real page
            speed, then get a prioritized fix list without the agency jargon.
          </p>
          <div className="mt-1 w-full max-w-xl">
            <AuditForm />
          </div>
          <p className="text-xs text-muted-foreground">
            Free, no sign-up needed — scans typically finish in 30–60 seconds.
          </p>
        </div>

        <aside
          aria-label="Illustrative sample audit output"
          className="rounded-2xl border border-border bg-card p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                example-bakery.com
              </p>
              <p className="text-xs text-muted-foreground">
                6 pages audited · Desktop &amp; Mobile
              </p>
            </div>
            <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
              Illustrative preview
            </span>
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Overall SEO score
              </p>
              <p className="mt-0.5 text-3xl font-bold tabular-nums text-primary">
                78{" "}
                <span className="text-sm font-medium text-muted-foreground">
                  / 100
                </span>
              </p>
            </div>
            <p className="text-right text-xs text-muted-foreground">
              4 checks passed
              <br />2 need attention
            </p>
          </div>

          <ul className="mt-4 divide-y divide-border border-y border-border text-xs">
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="font-medium text-foreground">
                Page titles &amp; descriptions
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-success">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                Pass
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="font-medium text-foreground">
                Heading structure
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <AlertTriangle aria-hidden="true" className="size-3.5" />
                Needs work
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="font-medium text-foreground">
                Mobile speed (LCP)
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <AlertTriangle aria-hidden="true" className="size-3.5" />
                Needs work
              </span>
            </li>
          </ul>

          <div className="mt-4 rounded-lg bg-muted/70 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              Top plain-language fix
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Your <span className="font-medium text-foreground">/menu</span>{" "}
              page has two H1 headings. Keep one main H1 at the top so Google
              knows what the page is about.
            </p>
          </div>
        </aside>
      </section>

      <section
        aria-labelledby="how-it-works-heading"
        className="border-t border-border pt-10"
      >
        <h2
          id="how-it-works-heading"
          className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
        >
          How an audit runs
        </h2>
        <ol className="mt-6 grid gap-8 sm:grid-cols-3">
          {steps.map((item) => (
            <li key={item.step} className="flex flex-col gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-xs font-semibold tabular-nums text-primary">
                  {item.step}.
                </span>
                <h3 className="text-base font-semibold text-foreground">
                  {item.title}
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {item.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="checks-heading"
        className="border-t border-border pt-10"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2
            id="checks-heading"
            className="text-base font-semibold tracking-tight text-foreground"
          >
            What we check on every page
          </h2>
          <p className="text-sm text-muted-foreground">
            6 core signals combined into one score
          </p>
        </div>
        <ul className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {checks.map((check) => (
            <li key={check.label} className="flex items-start gap-3">
              <check.icon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-primary"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {check.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {check.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
