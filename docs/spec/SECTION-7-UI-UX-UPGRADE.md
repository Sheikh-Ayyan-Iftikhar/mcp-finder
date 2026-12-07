# 7. UI/UX DESIGN SYSTEM (replaces the old Section 7)

Generated with the ui-ux-pro-max skill. Matched pattern: **Marketplace / Directory** ("search bar is the CTA"). Matched style: **Modern Dark** (developer tools, AI tool interfaces). Stack: **Next.js App Router + Tailwind + shadcn/ui + Lucide**.

## 7.0 Rule of work

Before building any page or component, load the `ui-ux-pro-max` skill and:

1. Persist the design system once: `--design-system --persist -p "MCP Discovery Platform" --output-dir <project-root>` (variance 4, motion 4, density 6). This creates `design-system/mcp-discovery-platform/MASTER.md`.
2. Read `MASTER.md` before every page. If `design-system/.../pages/<page>.md` exists, it overrides Master.
3. Run `--stack nextjs` and `--stack shadcn` queries before building search, cards, filters and dialogs.
4. Run the Pre-Delivery Checklist (7.9) before marking any page complete.

Do not re-generate the design system mid-project unless I ask (`--force` would discard decisions).

## 7.1 Visual direction

Dark-first premium developer SaaS, inspired by Linear, Vercel, Raycast and Stripe Dashboard (inspired, not copied). Premium minimalism, subtle borders, restrained gradients, soft ambient glow behind the hero search only. Avoid flat, depth-less layouts and text-heavy pages. Never use pure `#000000`.

## 7.2 Design tokens (semantic only, no raw hex in components)

Define as CSS variables, map to Tailwind and shadcn tokens in `globals.css`.

| Token | Value | Use |
|---|---|---|
| `--background` | `#090B10` | App background |
| `--sidebar` | `#0D1018` | Sidebar / filter panel |
| `--card` | `#121722` | Elevated surfaces |
| `--border` | `#222938` | Decorative dividers and card borders |
| `--border-strong` | `#3A4358` | Inputs, focusable controls (needs 3:1 against surface) |
| `--foreground` | `#F4F6FA` | Primary text |
| `--muted-foreground` | `#929BAD` | Secondary text (keep at 4.5:1 or better) |
| `--accent` | `#8B7CFF` | Primary CTA, focus ring, active state |
| `--success` | `#32C98A` | Verified, recently maintained |
| `--warning` | `#F5B942` | Maintenance uncertain |
| `--destructive` | `#EF4444` | Potential security concern |

Rules:
- Accent is used for one primary action per view, the focus ring and active nav, nothing else.
- Trust labels never rely on color alone: every badge has an icon and text.
- Verify contrast (4.5:1 text, 3:1 UI glyphs and input borders) in both states; fix tokens, not individual components.
- Spacing scale 4/8/12/16/24/32/48/64. Radius scale 6/8/12/16. Icon sizes as tokens (16/20/24), one stroke width (1.5px) across Lucide.

## 7.3 Typography

- UI and body: **Inter** (400/500/600), 16px base, line-height 1.5, via `next/font` with `display: swap`.
- Code, package names, config snippets, tool names: **JetBrains Mono** (400/500).
- Hero headline 48-64px, tight tracking (-0.02em); section titles 24-32px; card titles 16-18px; metadata 12-13px minimum (never below 12px).
- Limit long-form text to roughly 65-75 characters per line (about, contribute, docs).

## 7.4 Motion

- Micro-interactions 150-300ms, ease-out `cubic-bezier(0.16, 1, 0.3, 1)`; exits faster than enters.
- Card grids use a light stagger on first load (opacity + 16px rise, ~60ms stagger). No bounce, no decorative looping animation.
- Animate only `transform` and `opacity`, never width or height.
- Respect `prefers-reduced-motion` globally.
- Press and hover states change color, opacity or shadow only. No layout-shifting transforms.

## 7.5 Search experience (the product's main visual focus)

- Use shadcn `Command` (cmdk) for the search surface, not a custom input plus dropdown.
- Large hero input with search icon, `⌘K` / `Ctrl K` hint (detect platform), clickable example prompts under it, and a visible label or accessible name (placeholder is not a label).
- Debounced suggestions (200-300ms). Show recent searches when empty (from `search_history`).
- Loading: skeleton cards sized to match final cards (no generic spinner for content). Only show loading states for real async work.
- Results header: result count, active filter chips (removable), sort control.
- No-results state: explain what was searched, suggest broader terms, and offer the "describe your workflow" AI route and the Submit link. Never a blank screen or bare "0 results".
- AI-unavailable state: clearly say results are keyword-based, no error wall.
- Each AI recommendation shows a match-reason line and a "Limitations" line (pulled from real data only).

## 7.6 Components

**MCP card** (max 6 elements, uncluttered): name + avatar, 2-line clamped description, category badge, stars + language, one compatibility row (client icons with tooltips), one maintenance/trust badge, Save (icon button with `aria-label`, `aria-pressed`) and "View details".
- Whole card is one link target; Save is a separate control with no nested-click conflict.
- Hover: border brightens and 2px shadow lift, no size change.

**Trust badges** (map exactly to Section 2F labels): Verified source, Recently maintained, Maintenance uncertain, Security information unavailable, Potential security concern. Each has icon + text + tooltip showing the evidence used (last commit date, license, etc.).

**Detail page** (`/mcp/[slug]`): sticky header with name, trust badges, primary "Install" action; shadcn `Tabs` for Overview / Tools / Install / Security / Alternatives (URL-synced so tabs deep-link). Install tab: client selector, syntax-highlighted config in a mono block, copy button with success feedback, env var table.

**Compare page**: sticky first column with attribute labels, 2-4 columns, horizontal scroll inside its own container on mobile (never body scroll), difference highlighting, remove/add column controls.

**Filters**: persistent sidebar on desktop; shadcn `Sheet` (bottom/side drawer) on mobile with an applied-count badge and a sticky "Show N results" button.

**Forms** (submit, report, settings): visible labels, helper text, inline validation next to the field, specific error messages, disabled-while-submitting with success/error confirmation. Reveal advanced fields progressively.

**Use shadcn primitives** (`Command`, `Tabs`, `Dialog`, `Sheet`, `Badge`, `Skeleton`, `Tooltip`, `Table`, `Sonner`) rather than custom reimplementations.

## 7.7 Layout and responsiveness

Mobile-first. Test at 375, 768, 1024 and 1440px.
- **Mobile**: top bar with logo + search icon, bottom navigation (max 5: Explore, Search, Compare, Favorites, Account), filters in a sheet, single-column cards, 44x44px minimum touch targets with 8px+ spacing.
- **Tablet**: collapsible sidebar, 2-column grid.
- **Desktop**: persistent sidebar (filters on `/explore` and `/search`), 3-column grid, content max-width ~1280px.
- Viewport meta set, zoom never disabled, no horizontal page scroll, no fixed pixel container widths.
- Reserve space for images and badges to keep layout shift under 0.1; lazy-load below-the-fold content; `next/image` for avatars.
- Admin area uses higher density (compact tables, smaller gaps) than the marketing pages. Marketing pages stay spacious.

## 7.8 Landing page structure

Follow the Marketplace/Directory pattern: (1) premium nav, (2) hero with the headline and large natural-language search as the single primary CTA, (3) example prompts, (4) popular categories, (5) featured MCPs (real data), (6) recently added (real data), (7) how it works (Describe, Discover, Compare, Install), (8) trust and security explanation, (9) open-source contribution CTA with "Submit an MCP", (10) footer.

Headline: **Find the Right MCP for Anything You Want to Build.**
Supporting text: Discover, compare, and integrate MCP servers using intelligent search built for modern AI workflows.

If the database is empty, show an honest empty state ("Catalog is syncing"), never invented listings.

## 7.9 Accessibility and pre-delivery checklist (must pass per page)

- [ ] Contrast 4.5:1 for text and 3:1 for input borders and icons, verified in the final dark theme
- [ ] Visible keyboard focus ring on every interactive element; logical tab order; skip-to-content link
- [ ] Every icon-only button has an `aria-label`; no emoji used as icons (Lucide SVG only)
- [ ] `cursor-pointer` on clickable elements; hover and active states with 150-300ms transitions
- [ ] Loading skeletons match final layout; empty, error and success states exist for every data view
- [ ] `prefers-reduced-motion` respected
- [ ] No layout shift on hover or press; no horizontal page scroll at 375px
- [ ] Server Components by default, `'use client'` only for interactive pieces, Suspense boundaries around slow data
- [ ] Tab/URL state is deep-linkable (filters, sort, compare IDs in query params)
- [ ] Tested at 375, 768, 1024, 1440px

---

# Step 3 replacement (Section 11, "Build the UI")

### Step 3 — Build the UI

1. Load the `ui-ux-pro-max` skill; generate and persist the design system (7.0).
2. Implement tokens, fonts and base shadcn components first, then layout shell (nav, sidebar, mobile bottom nav).
3. Build pages in this order: landing + search, explore, detail, compare, then user and admin pages.
4. Each page must pass the 7.9 checklist before moving on.
5. Use real catalog data only; where empty, show honest empty states.
