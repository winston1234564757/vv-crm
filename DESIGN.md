---
name: VV CRM
description: Light workshop dashboard for electronics sales and repair management
---

# Design System: VV CRM (v3)

## 1. Overview

**Creative North Star: "Warm workshop, cool tool."**

VV CRM is a digital companion for a working electronics workshop — behind the counter, on a desktop, during active customer interactions. The brand personality stays warm and human (a craftsperson's companion, not a boardroom ERP), but that warmth lives in **copy, spacing, soft radii and human empty states**, not in the background hue.

The visual system is a **light, restrained, cool-neutral** interface with a single **teal accent**. It is deliberately not the warm cream / violet-on-ivory look of v1 (that palette reads as a generic AI-CRM default). Surfaces are near-white and neutral; the teal earns attention only on interactive and stateful elements.

**Key characteristics:**
- Light theme, clean off-white neutral surfaces (chroma ~0) — no warm cream tint.
- One cool teal accent, used for actions / selection / state only (≤10% of surface).
- Solid surfaces. No glassmorphism, no backdrop-blur, no gradient fills — with the two narrow exceptions in §2.1 and §4.1.
- Grotesk type pairing: Space Grotesk (display / KPI numbers) + Hanken Grotesk (body / UI).
- Tabular figures for all tables, money and KPI stats.
- Space and weight carry hierarchy; motion conveys state, never decorates.

## 2. Color (OKLCH, tokens in `src/app/globals.css`)

**The solid-surface rule.** Every panel is opaque. Shadows are shallow and neutral: `0 1px 3px oklch(0% 0 0 / 0.05)`.

### Neutrals (cool-neutral, near chroma 0)
- `--color-bg` `oklch(98.4% 0.002 240)` — page background.
- `--color-surface` `oklch(100% 0 0)` — cards / panels.
- `--color-sidebar` `oklch(97% 0.003 240)` — sidebar / secondary panel layer.
- `--color-border` `oklch(92% 0.004 240)`, `--color-border-strong` `oklch(87% 0.006 240)`.
- `--color-hover` `oklch(96% 0.004 240)` — hover / selected-row wash.

### Ink / text
- `--color-ink` `oklch(23% 0.012 250)` — primary text (≥4.5:1 on surface).
- `--color-muted` `oklch(45% 0.012 250)` — secondary text / labels.
- `--color-faint` `oklch(56% 0.012 250)` — tertiary only; never for body or placeholders.

### Accent (teal)
- `--color-accent` `oklch(51% 0.11 194)` — primary actions, active tab, selection. Use as a **fill with `--color-on-accent` (white) text**; contrast-verified for button labels.
- `--color-accent-hover` `oklch(45% 0.11 194)`, `--color-accent-active` `oklch(39% 0.10 194)`.
- `--color-accent-subtle` `oklch(51% 0.08 194 / 0.12)` — active/selected tint.
- `--color-accent-ink` `oklch(40% 0.09 194)` — teal **text** on light backgrounds (darkened for ≥4.5:1).

### Semantic (each with a `-subtle` tint for badges)
- `--color-success` `oklch(52% 0.13 162)` — completed, in stock, confirmations.
- `--color-warning` `oklch(62% 0.14 74)` — low stock, attention.
- `--color-danger` `oklch(53% 0.19 26)` — errors, destructive, overdue.
- `--color-info` `oklch(54% 0.11 236)` — informational indicators.

Legacy token names (`--color-violet`, `--color-warm-*`, `--color-text-*`, `--color-rose/amber/emerald/cyan`, `--color-iris`) remain as aliases with identical values so un-migrated markup keeps working. Migrate off them file-by-file; do not add new usages.

### 2.1 The inverse surface (v3)

One dark plate is allowed per screen, and only to carry that screen's single most important number — today it is the dashboard hero. It is **not** a dark theme: the rest of the page stays light, and there is no theme toggle behind it.

- `--color-inverse-surface` `oklch(23% 0.012 250)` (= ink), `--color-inverse-elevated`, `--color-inverse-border`.
- `--color-inverse-ink` / `--color-inverse-muted` — text on the plate. `--color-ink` disappears on it, so it must never be used there.
- `--color-accent-on-inverse` `oklch(76% 0.12 194)` — the accent at L 51% lands at ~2.5:1 on the plate and is unreadable as text; this is the only teal allowed on it. Same reasoning for `--color-success-on-inverse` / `--color-danger-on-inverse`.

**Rules:** exactly one per screen; never nested inside another surface; never used for a whole section, a sidebar or a modal. If a second plate ever seems necessary, the screen has a hierarchy problem, not a colour problem.

## 3. Typography

- **Display** — Space Grotesk. Headings and KPI numbers only. `.font-display`, letter-spacing -0.02em (floor -0.04em). Never in body, labels, buttons.
- **Body / UI** — Hanken Grotesk (`--font-sans`). Carries labels, buttons, tables, forms, body.
- **Numbers** — `.tabular` (`font-variant-numeric: tabular-nums`) on every table cell, money value and stat.
- Fixed rem scale (not fluid). Tighter ratio (~1.2). Prose 65–75ch; data tables may run denser.
- Do not pair with Inter / Roboto / system defaults for display.

## 4. Elevation, radius, spacing

- Card shadow `0 1px 3px oklch(0% 0 0 / 0.05)`, hover `0 4px 14px oklch(0% 0 0 / 0.08)`.
- Radius scale: `--radius-xs 6 · sm 8 · md 10 · lg 12 · xl 16`. Cards `lg`, buttons/inputs `md`, badges pill.
- Vary spacing for rhythm; space is hierarchy. Avoid nested cards (a card inside a card is always wrong).

### 4.1 Bento grid and chart fills (v3)

**Bento.** A dashboard may lay its cards out on a 12-column grid at `lg` (6 at `md`, one column below that) with cells of unequal width — that asymmetry is what carries emphasis, and it replaces reaching for decoration. A bento cell **is** the card: nothing inside it may be another card. Grouping inside a cell is done with a `border-t` rule or a `bg-hover` panel, never a second bordered, shadowed surface. Spans are static utility classes; Tailwind cannot see an interpolated `col-span-${n}`.

**Chart fills.** A vertical gradient from the series colour to transparent, under a line or area mark, is allowed. It is how an area chart reads its own baseline, not ornament.

**Chart glow — inverse plate only.** A blurred copy of the series line may sit under the crisp one, giving the stroke a soft halo. Permitted **only** on a line drawn on the inverse plate, where the light bleed is what separates the mark from a near-black field. The filter is a plain `feGaussianBlur` over a line already stroked in the series colour — do not set `flood-color` from a CSS custom property, which several browsers fail to resolve inside filter primitives, turning the halo black.

Everything else stands: no gradients on panels, buttons, badges or text; no glow on any light surface, no glass, no backdrop-blur.

## 5. Components

- **Button** (`ui/Button.tsx`) — the single primitive. Variants: primary (teal fill), secondary (bordered), ghost, danger. Sizes sm/md/lg. Always has default/hover/active/focus/disabled/loading. Replaces all copy-pasted CTA blocks.
- **Tabs** (`ui/Tabs.tsx`) — accessible state-based tabs (`role=tablist`, arrow-key nav, underline). For in-page toggles.
- **SectionTabs** (`layout/SectionTabs.tsx`) — route-based tabs derived from `nav-config`; the "theme → page with tabs" navigation pattern. Mounted once in `admin/layout.tsx`.
- **Badge** (`ui/Badge.tsx`) — semantic pill (neutral/accent/success/warning/danger/info).
- **StandardCard**, **Input**, **Drawer**, **SearchSelect**, **TagSelect** — existing primitives, retone to new tokens.
- **Navigation** — grouped sidebar (5 domain groups + Dashboard/Settings/Store-launch standalone), single source `src/lib/nav-config.ts`. Active state = full background tint (`--color-accent-subtle`), never a side-stripe.
- **Tables** — border separation, no card-in-card. Header = label style. Hover wash on interactive rows. `overflow-x-auto` on mobile.

### Public storefront icons · 20 December 2026

Use `MarketIcon` from `src/components/shop/MarketIcon.tsx` for storefront actions, navigation, diagnostic reports, service categories and the shop trust section. The 25 symbols use a 24-unit grid, 1.85-unit rounded outlines and a lime detail. Use `repair` for service and `trade` for exchange. Keep decorative SVGs hidden from assistive technology and provide accessible names on controls. Retain standard control glyphs for chevrons, close, steppers and loading states. Allow at least 44 CSS pixels for new primary actions, including when the desktop root font is 14px.

### CRM icons for repair and service

- **Source:** Lucide React, already installed. The single repair symbol is the rounded outline **Wrench**, accessed through `IconRepair` in `src/components/icons.tsx`.
- **Usage:** repair and service links and actions in CRM menus, navigation and forms. Import `IconRepair` rather than a separate Wrench, an inline tool SVG or a repair emoji.
- **Geometry:** 24×24 source grid; `strokeWidth={1.75}`, round caps/joins, `currentColor`, no fill. Use 16px next to compact labels, 18–20px in navigation and 20–24px in larger states. Keep a 44px minimum interactive target independent of glyph size.
- **Accessibility:** decorative SVGs use `aria-hidden`; icon-only controls carry their own Ukrainian accessible label. Color comes from the surrounding default/active/disabled state.

## 6. Motion

- 150–250 ms UI transitions; easing `cubic-bezier(0.23, 1, 0.32, 1)` (strong ease-out, no bounce).
- Press feedback `scale(0.97)` on `:active` (`.btn-press`).
- Entry: opacity + translateY(4px), 40 ms stagger. No orchestrated page-load sequences.
- `prefers-reduced-motion`: keep opacity/color, drop movement (already guarded in globals.css).
- Motion conveys state only. No decorative micro-motion.

## 7. Do / Don't

### Do
- Keep surfaces solid, neutral and near-white.
- Keep the palette restrained — one teal accent, semantic colors for meaning.
- Use `.font-display` for headings/KPIs and `.tabular` for all figures.
- Give every interactive component all its states.
- Write warm, human copy and generous, teaching empty states.

### Don't
- Don't reintroduce warm-cream backgrounds or violet-on-ivory.
- Don't use glassmorphism, backdrop-blur or glow orbs. Gradient fills and stroke glow are confined to chart marks, and the glow to the inverse plate (§4.1).
- Don't put more than one inverse plate on a screen, or use `--color-ink` / plain `--color-accent` on it (§2.1).
- Don't use side-stripe accent borders or gradient text.
- Don't use display/serif fonts in labels, buttons or data.
- Don't nest cards — including inside a bento cell — or animate layout properties (width/height/top/left).
- Don't reach for a modal first — exhaust inline / progressive alternatives.


## 8. Storefront task pages

The public `/shop` storefront keeps its blue/lime brand tokens. CRM modal workflows remain independent.

- Cart `/shop/cart`, wishlist `/shop/wishlist`, checkout `/shop/checkout`, repair booking `/shop/repair/booking` and Trade-In valuation `/shop/trade-in/evaluate` are full pages with an H1, a visible parent link and ordinary document scrolling. Use `StorefrontTaskPage`; never mount these forms in a portal, drawer or dialog.
- Keep the existing server validation, pricing, promo and submission actions. A route transition must not submit a form.
- Cart/wishlist retain their established local storage. Unsubmitted form drafts and repair selection use session storage in the current tab, with memory fallback. Clear form drafts after successful submission; never put contact data in URLs. Service and desired product IDs may appear in query parameters.
- Do not render the floating mobile cart over task pages. Empty cart/checkout states link to the catalog. Navigation menus, search suggestions and filter controls remain contextual navigation controls.
- Product photo enlargement uses `/shop/device/[id]/photos` and `/shop/accessory/[id]/photos`; keep the product return link visible. Gallery thumbnails are selection buttons, not route tabs.
- Mark personal task pages `noindex,follow`; they are not marketing landing pages.

## 9. Storefront campaign artwork

- On mobile, show the full campaign image with `object-fit: contain` in a shared 4:3 artwork frame. Product edges and the Trade-In arrows must remain visible. Use the same frame in the admin mobile preview.
- The image frame reaches the bottom of every slide. Shared carousel height must not leave a blank band under shorter campaigns.
- Blend only empty photo margins into the matching campaign background. Keep the fade clear of the actual products; position the `picture` wrapper for Next Image `fill`.
- Desktop campaigns retain the split text/photo composition. Check the first and third campaigns at 320px and 390px after editing campaign artwork.
- Dark studio artwork uses a four-edge mask on the actual image bounds, preserving its intrinsic aspect ratio. Do not apply this mask to a wider letterbox frame: that leaves the square photo edges visible.
