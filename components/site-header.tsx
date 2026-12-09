import Link from "next/link";
import { Gauge } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/results", label: "Results" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 text-base font-bold tracking-tight text-foreground"
        >
          <span
            aria-hidden="true"
            className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground"
          >
            <Gauge className="size-4" />
          </span>
          SEO Audit Dashboard
        </Link>
        <div className="flex items-center gap-x-2">
          <nav
            aria-label="Primary"
            className="flex flex-wrap items-center gap-x-1 gap-y-1"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] items-center rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
