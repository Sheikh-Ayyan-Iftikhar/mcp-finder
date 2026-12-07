# Contributing to MCP Discovery

Thanks for helping improve MCP Discovery.

## What this project is

MCP Discovery is a Next.js app that helps people find MCP servers using data from the official MCP Registry.

- Catalog source: Official MCP Registry (real data only)
- Current mode: **local catalog** (`public/catalog.json`) + **keyword search** (no DB, no AI required)
- Deployed: https://mcp-discovery-beta.vercel.app
- Repo: https://github.com/Sheikh-Ayyan-Iftikhar/mcp-finder

## Ground rules (important)

- **No fabricated data.** Never invent stars, licenses, compatibility, tool lists, or security claims.
- Use provenance labels: **Verified / Inferred / Not available**.
- If data is missing, show **Not available** (not `0`, not a guess).
- Security UI must never claim "safe/secure/audited" unless backed by real evidence.
- Keep the app working without AI keys and without a database.

## Local setup

```bash
npm install
npm run dev
```

## Useful commands

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run verify
```

## How to contribute

1. Pick an issue (or open one).
2. Create a branch.
3. Make a focused change.
4. Run checks (`npm run verify`).
5. Open a PR with screenshots for UI changes.

## Good places to contribute

See `docs/ROADMAP-ISSUES.md` for ready-to-open GitHub issue drafts (copy/paste into GitHub Issues).
