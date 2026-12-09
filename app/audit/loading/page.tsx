import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StepProgress } from "@/components/step-progress";

export const metadata: Metadata = {
  title: "Audit in Progress",
};

const steps = [
  "Discovering & scanning pages",
  "Running technical checks",
  "Fetching speed score",
  "Compiling your report",
];

export default async function AuditLoadingPage({
  searchParams,
}: {
  searchParams: Promise<{ url?: string }>;
}) {
  const { url } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8 pb-8">
      <div className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Analyzing your website
          </h1>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to Home
          </Link>
        </div>
        {url ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Running an SEO audit on{" "}
            <span className="font-medium break-all text-foreground">{url}</span>
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Most audits take 30–60 seconds depending on the size of the site —
            we check up to 10 key pages.
          </p>
        )}
      </div>

      <StepProgress steps={steps} domain={url} />
    </div>
  );
}