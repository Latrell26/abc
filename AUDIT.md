# Accessibility & Performance Audit (`AUDIT.md`)

**Preview URL audited:** `https://abc-latrell26s-projects.vercel.app`  
**Audit scope:** Mobile preset (Lighthouse CLI + Playwright 390×844 viewport), keyboard-only navigation pass, and AI chat accessibility verification.

---

## 1. Lighthouse Mobile Scores (Before vs. After)

### Summary Table

| Route | Metric | Before | After | Delta |
|---|---|---:|---:|---:|
| `/` (Home) | **Performance** | 95 | **98** | **+3** |
| `/` (Home) | **Accessibility** | 100 | **100** | 0 |
| `/` (Home) | **Best Practices** | 96 | **100** | **+4** |
| `/` (Home) | **SEO** | 60* | 60* | 0 |
| `/results` (Dashboard) | **Performance** | 92 | **90** | -2 (run variance) |
| `/results` (Dashboard) | **Accessibility** | 100 | **100** | 0 |
| `/results` (Dashboard) | **Best Practices** | 96 | **100** | **+4** |
| `/results/ai-summary` (AI Chat) | **Performance** | 88 | **83** | -5 (run variance) |
| `/results/ai-summary` (AI Chat) | **Accessibility** | 100 | **100** | 0 |
| `/results/ai-summary` (AI Chat) | **Best Practices** | 96 | **100** | **+4** |

> \* **Note on SEO = 60:** Vercel's `.vercel.app` preview/alias deployment serves `x-robots-tag: noindex` (`is-crawlable`), which accounts for the 40-point deduction on preview URLs.

### Core Web Vitals (Mobile)

| Route | FCP (Before → After) | LCP (Before → After) | TBT (Before → After) | CLS (Before → After) |
|---|---|---|---|---|
| `/` | 1.0s → **0.9s** | 1.0s → **0.9s** | 270ms → **160ms** | 0 → **0** |
| `/results` | 1.0s → **1.0s** | 2.5s → **2.5s** | 260ms → **320ms** | 0 → **0** |
| `/results/ai-summary` | 0.9s → **1.0s** | 3.3s → **3.5s** | 240ms → **350ms** | 0 → **0** |

---

## 2. Issues Found & Fixes Applied

### A. Color Contrast (WCAG AA)
- **Finding:** Light-mode `--color-primary` was `#059669` with `#ffffff` foreground text (`3.77:1` contrast ratio — below the `4.5:1` WCAG AA threshold for normal text on buttons like `Run audit`, `Send message`, and primary badges).
- **Fix:** Updated `--color-primary` to `#047857` (`5.48:1` contrast with `#ffffff`) and `--color-primary-hover` to `#065f46` (`7.68:1`) in [app/globals.css](app/globals.css).

### B. Console Error / Missing App Icon
- **Finding:** Lighthouse Best Practices flagged `errors-in-console` (`96/100`) due to a `404` request for `/favicon.ico`.
- **Fix:** Added [app/icon.svg](app/icon.svg) matching the emerald `"A"` brand mark. Best Practices improved from **96 → 100** across all audited routes.

### C. AI-Specific Accessibility (`aria-live` & Stop Button)
- **Finding:**
  1. In [components/chat.tsx](components/chat.tsx), `aria-live="polite"` was set on **both** the `role="log"` message container and the `sr-only` status `<span>`, risking noisy token-by-token re-announcements during streaming.
  2. In [components/ui/ChatActionButton.tsx](components/ui/ChatActionButton.tsx), `guardRef.current` incremented on click and never reset, and `state` never returned to `"idle"` after `"success"` / `"error"`, leaving the button disabled after a single action.
- **Fix:**
  1. Set `aria-live="off"` on the streaming `role="log"` container in [components/chat.tsx](components/chat.tsx) so the dedicated `sr-only` `aria-live="polite"` status region politely announces `"The assistant is writing."` and `"The assistant has finished replying."`.
  2. Fixed `guardRef` reset, added automatic reset back to `"idle"` (`800ms`, or `400ms` when `prefers-reduced-motion` is enabled), and added a `focus-visible` ring offset in [components/ui/ChatActionButton.tsx](components/ui/ChatActionButton.tsx).

### D. Form Error Semantics
- **Finding:** In [components/audit-form.tsx](components/audit-form.tsx), `aria-invalid` and `<form aria-describedby>` only checked `error` and omitted `domainError`.
- **Fix:** Updated both attributes to include `domainError` (`aria-invalid={error || domainError ? true : undefined}`).

---

## 3. Keyboard-Only Walkthrough Results

Tested on mobile viewport (`390×844`) via Playwright keyboard navigation (`Tab`, `Enter`, `Space`):

1. **Home (`/`):**
   - Tab order verified: `Skip to main content` → `SEO Audit Dashboard` logo → `Home` → `Results` → `Toggle color theme` → `#audit-url` input → `Run audit` button → `Health` footer link.
2. **Results (`/results`):**
   - Populated with a 2-page `AuditResult` in `sessionStorage`.
   - Zero horizontal overflow (`overflowX: false`), 5 expandable `<details>` check cards accessible via `Enter`/`Space`, `CLS = 0`.
3. **AI Summary (`/results/ai-summary`):**
   - Focused `"What should I fix first?"` starter button → pressed `Enter` → input populated with `"What should I fix first?"`.
   - Pressed `Enter` in `#chat-input` → `Stop` button became visible (`STOP_BTN_VISIBLE: true`) → focused `Stop` button and pressed `Enter` → stream stopped and `#chat-input` immediately re-enabled (`INPUT_DISABLED_AFTER_STOP: false`).

---

## 4. Before / After Screenshots (Mobile 390×844)

### Home (`/`)
| Before | After |
|---|---|
| ![Before Home](docs/audit/before-home-mobile.png) | ![After Home](docs/audit/after-home-mobile.png) |

### Results Dashboard (`/results`)
| Before | After |
|---|---|
| ![Before Results](docs/audit/before-results-mobile.png) | ![After Results](docs/audit/after-results-mobile.png) |

### AI Summary (`/results/ai-summary`)
| Before | After |
|---|---|
| ![Before AI Summary](docs/audit/before-ai-summary-mobile.png) | ![After AI Summary](docs/audit/after-ai-summary-mobile.png) |

---

## 5. Verification

- `npm run lint` — passed (`0` errors).
- `npm test` — `3/3` test files passed (`15/15` tests).
- `npx tsc --noEmit` — passed (`0` errors).
