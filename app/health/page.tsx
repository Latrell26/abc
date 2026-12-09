import type { Metadata } from "next";
import { headers } from "next/headers";
import { CheckCircle2, Clock, Globe, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Health",
  description: "Health status of the deployed service and its integrations.",
};

export const dynamic = "force-dynamic";

type HealthData = {
  status: string;
  timestamp: string;
  region: string;
  env: {
    geminiConfigured: boolean;
    psiConfigured: boolean;
  };
};

async function getHealth(): Promise<HealthData> {
  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const protocol = headersList.get("x-forwarded-proto") ?? "http";
  const res = await fetch(`${protocol}://${host}/api/health`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Health endpoint returned ${res.status}`);
  }
  return res.json() as Promise<HealthData>;
}

function StatusCard({
  label,
  value,
  tone = "info",
  icon: CustomIcon,
}: {
  label: string;
  value: string;
  tone?: "ok" | "error" | "info";
  icon?: typeof CheckCircle2;
}) {
  const Icon =
    CustomIcon ?? (tone === "ok" ? CheckCircle2 : tone === "error" ? XCircle : Globe);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-5">
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-lg",
          tone === "ok"
            ? "bg-success-bg text-success"
            : tone === "error"
              ? "bg-danger-bg text-danger"
              : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <p
          className={cn(
            "mt-0.5 truncate text-base font-bold",
            tone === "ok"
              ? "text-success"
              : tone === "error"
                ? "text-danger"
                : "text-foreground",
          )}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

export default async function HealthPage() {
  let data: HealthData | null = null;
  let fetchError: string | null = null;

  try {
    data = await getHealth();
  } catch (err) {
    fetchError = err instanceof Error ? err.message : "Unknown error";
  }

  return (
    <div className="flex flex-col items-start gap-8 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          System health
        </h1>
        <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">
          Status of the deployed service and its external integrations.
        </p>
      </div>

      {data ? (
        <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatusCard
            label="Status"
            value={data.status}
            tone={data.status.toLowerCase() === "ok" ? "ok" : "error"}
          />
          <StatusCard label="Region" value={data.region} icon={Globe} />
          <StatusCard
            label="Checked at"
            value={new Date(data.timestamp).toLocaleString()}
            icon={Clock}
          />
          <StatusCard
            label="Gemini API key"
            value={data.env.geminiConfigured ? "Configured" : "Not set"}
            tone={data.env.geminiConfigured ? "ok" : "error"}
          />
          <StatusCard
            label="PageSpeed API key"
            value={data.env.psiConfigured ? "Configured" : "Not set"}
            tone={data.env.psiConfigured ? "ok" : "error"}
          />
        </div>
      ) : (
        <div
          role="alert"
          className="flex w-full items-center gap-3 rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-danger"
        >
          <XCircle aria-hidden="true" className="size-5 shrink-0" />
          <p className="text-sm">
            Failed to reach health endpoint: {fetchError}
          </p>
        </div>
      )}

      <p className="rounded-md bg-muted px-4 py-2 text-xs font-medium text-muted-foreground">
        Fetched server-side from /api/health — reports booleans only, never key
        values.
      </p>
    </div>
  );
}