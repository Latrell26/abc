"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clearAuditStorage } from "@/lib/audit-storage";
import { cn } from "@/lib/utils";

const URL_PATTERN = /^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(:\d{1,5})?(\/\S*)?$/i;

export function AuditForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = url.trim();
    if (!trimmed) {
      setError("Please enter a website URL.");
      return;
    }
    if (!URL_PATTERN.test(trimmed)) {
      setError("That doesn't look like a valid URL. Try e.g. example.com");
      return;
    }

    setError(null);
    // Drop any previous run (result + chat cache) so the loading screen
    // and dashboard can never render stale data from an older audit.
    clearAuditStorage();
    router.push(`/audit/loading?url=${encodeURIComponent(trimmed)}`);
  }

  return (
    <form onSubmit={handleSubmit} className="w-full" noValidate>
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <label htmlFor="audit-url" className="sr-only">
            Website URL to audit
          </label>
          <input
            ref={inputRef}
            id="audit-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="url"
            value={url}
            suppressHydrationWarning
            onChange={(event) => {
              setUrl(event.target.value);
              if (error) setError(null);
            }}
            placeholder="https://example.com"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "url-error url-hint" : "url-hint"}
            className={cn(
              "h-[3.25rem] w-full rounded-xl border bg-background pr-11 pl-11 text-base text-foreground shadow-sm transition placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-3 dark:bg-card",
              error
                ? "border-danger focus-visible:border-danger focus-visible:ring-danger/25"
                : "border-input focus-visible:border-primary focus-visible:ring-primary/30",
            )}
          />
          {url.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setUrl("");
                if (error) setError(null);
                inputRef.current?.focus();
              }}
              aria-label="Clear URL"
              className="absolute top-1/2 right-1.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
        <Button type="submit" size="lg" className="h-[3.25rem] px-6 text-base">
          Run audit
        </Button>
      </div>
      {error ? (
        <p id="url-error" role="alert" className="mt-2 text-left text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div
        id="url-hint"
        className="mt-2.5 flex flex-wrap items-center justify-start gap-x-2 gap-y-1 text-xs text-muted-foreground"
      >
        <span>Enter a domain like example.com or a full URL.</span>
        <button
          type="button"
          onClick={() => {
            setUrl("https://example.com");
            if (error) setError(null);
          }}
          className="inline-flex min-h-[36px] items-center rounded px-1.5 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          Try an example
        </button>
      </div>
    </form>
  );
}