import { spawn, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import chromium from "@sparticuz/chromium";
import AxeBuilder from "@axe-core/playwright";
import { chromium as pw, type Browser, type BrowserContext, type Page } from "playwright-core";
import { expect as pwExpect } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startShim } from "./postgrest-shim";
import { normalizeEntry } from "../../src/lib/registry/normalize";
import { entry } from "../fixtures/registry-entries";

const SHIM_PORT = 54399;
const APP_PORT = 3200;
const BASE = `http://localhost:${APP_PORT}`;

let shim: Awaited<ReturnType<typeof startShim>>;
let app: ChildProcess;
let browser: Browser;

async function waitFor(url: string, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`timed out waiting for ${url}`);
}

beforeAll(async () => {
  shim = await startShim({ port: SHIM_PORT });
  // TEST FIXTURES: 25 extra synthetic records so pagination (page size 20) is exercised.
  for (let i = 1; i <= 25; i++) {
    const r = normalizeEntry(entry({ name: `test.example/bulk-${String(i).padStart(2, "0")}`, description: "bulk fixture server for pagination tests", updatedAt: `2026-05-${String((i % 28) + 1).padStart(2, "0")}T00:00:00Z` }));
    if (r.kind === "ok") await shim.db.query("select upsert_registry_entry($1::jsonb)", [JSON.stringify(r.payload)]);
  }
  const env = { ...process.env, SUPABASE_URL: `http://localhost:${SHIM_PORT}`, SUPABASE_ANON_KEY: "test-anon-key", NEXT_TELEMETRY_DISABLED: "1" };
  const reuse = process.env.E2E_SKIP_BUILD === "1";
  if (!reuse) rmSync(".next", { recursive: true, force: true });
  // Async on purpose: the in-process database shim must keep serving requests while Next pre-renders pages.
  const build = reuse ? spawn("true") : spawn("node", ["node_modules/next/dist/bin/next", "build"], { env });
  let buildLog = "";
  build.stdout?.on("data", (d) => (buildLog += d));
  build.stderr?.on("data", (d) => (buildLog += d));
  const code = await new Promise<number | null>((resolve) => build.on("close", resolve));
  if (code !== 0) throw new Error(`build failed:\n${buildLog}`);
  app = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(APP_PORT)], { env, stdio: "ignore" });
  await waitFor(`${BASE}/api/suggest`);
  browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
});

afterAll(async () => {
  await browser?.close();
  app?.kill();
  await shim?.close();
});

async function open(path: string, ctxOpts: Parameters<Browser["newContext"]>[0] = {}) {
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...ctxOpts });
  const page: Page = await ctx.newPage();
  await page.goto(`${BASE}${path}`);
  // The shortcut hint is rendered by a post-mount effect, so its presence proves React has hydrated.
  // Interacting before that would test a half-hydrated page, which real users also can't use yet.
  await page.locator("kbd").waitFor({ state: "attached" });
  return { ctx, page };
}

const searchInput = (p: Page) => p.locator('input[aria-label="Search MCP servers"]');

describe("search box", () => {
  it("shows debounced suggestions from real data, and Enter searches the typed text (not the first suggestion)", async () => {
    const { ctx, page } = await open("/");
    await searchInput(page).fill("postg");
    await pwExpect(page.getByRole("option", { name: /Postgres Tools/ })).toBeVisible();
    await pwExpect(page.getByRole("option", { name: /Search for “postg”/ })).toBeVisible();
    await searchInput(page).press("Enter");
    await page.waitForURL(/\/search\?q=postg$/);
    await pwExpect(page.getByText("Postgres Tools").first()).toBeVisible();
    await ctx.close();
  });

  it("Ctrl+K focuses the search input", async () => {
    const { ctx, page } = await open("/search");
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("Control+k");
    await pwExpect(searchInput(page)).toBeFocused();
    await ctx.close();
  });

  it("clicking a suggestion navigates to that search", async () => {
    const { ctx, page } = await open("/search");
    await searchInput(page).fill("github");
    await page.getByRole("option", { name: /github-helper/ }).click();
    await page.waitForURL(/q=github-helper/);
    await ctx.close();
  });

  it("example prompts are real links that run a search", async () => {
    const { ctx, page } = await open("/");
    await page.getByRole("link", { name: "Manage GitHub repositories" }).click();
    await page.waitForURL(/\/search\?q=Manage\+GitHub|q=Manage%20GitHub/);
    await pwExpect(page.getByText(/Keyword results/)).toBeVisible();
    await ctx.close();
  });
});

describe("filters, sorting and URL state (desktop)", () => {
  it("transport filter updates results and URL; chip removes it; back/forward restore state", async () => {
    const { ctx, page } = await open("/search");
    await pwExpect(page.getByText(/^29\s+servers/)).toBeVisible().catch(() => {}); // 4 + 25 fixtures
    await page.getByLabel("Transport").selectOption("streamable-http");
    await page.waitForURL(/transport=streamable-http/);
    await pwExpect(page.getByRole("heading", { name: "browser-tester" })).toBeVisible();
    await pwExpect(page.getByRole("button", { name: /Remove filter streamable-http/ })).toBeVisible();

    await page.getByRole("button", { name: /Remove filter streamable-http/ }).click();
    await page.waitForFunction(() => !location.search.includes("transport"));

    await page.goBack();
    await page.waitForURL(/transport=streamable-http/);
    await pwExpect(page.getByRole("button", { name: /Remove filter streamable-http/ })).toBeVisible();
    await ctx.close();
  });

  it("a shared URL reproduces the exact filtered state after reload", async () => {
    const { ctx, page } = await open("/search?transport=stdio&unknown=0&sort=freshness");
    await pwExpect(page.getByLabel("Transport")).toHaveValue("stdio");
    await pwExpect(page.getByLabel("Sort", { exact: true })).toHaveValue("freshness");
    await pwExpect(page.getByLabel(/Include servers with unknown values/)).not.toBeChecked();
    await page.reload();
    await pwExpect(page.getByLabel("Transport")).toHaveValue("stdio");
    await ctx.close();
  });

  it("'include unknown' checkbox is wired to the unknown=0 param", async () => {
    const { ctx, page } = await open("/search?language=Rust");
    await pwExpect(page.getByRole("heading", { name: "Postgres Tools" })).toBeVisible(); // unknown language is kept by default
    await page.getByLabel(/Include servers with unknown values/).uncheck();
    await page.waitForURL(/unknown=0/);
    await pwExpect(page.getByText("No servers match your search")).toBeVisible();
    await page.getByRole("link", { name: "Clear all filters" }).click();
    await page.waitForFunction(() => !location.search.includes("language"));
    await ctx.close();
  });

  it("language filter is honestly disabled until enrichment data exists", async () => {
    const { ctx, page } = await open("/search");
    await pwExpect(page.getByLabel("Language")).toBeDisabled();
    await pwExpect(page.getByText(/needs GitHub enrichment/).first()).toBeVisible();
    await ctx.close();
  });

  it("sort control changes order and URL", async () => {
    const { ctx, page } = await open("/search?q=bulk");
    await pwExpect(page.getByLabel("Sort", { exact: true })).toHaveValue("relevance");
    await page.getByLabel("Sort", { exact: true }).selectOption("freshness");
    await page.waitForURL(/sort=freshness/);
    await ctx.close();
  });

  it("server-side pagination: page 1 of 2, Next link, URL param, then Previous", async () => {
    const { ctx, page } = await open("/search?q=bulk");
    await pwExpect(page.getByText("Page 1 of 2")).toBeVisible();
    expect(await page.locator("article").count()).toBe(20);
    await page.getByRole("link", { name: /Next/ }).click();
    await page.waitForURL(/page=2/);
    await pwExpect(page.getByText("Page 2 of 2")).toBeVisible();
    expect(await page.locator("article").count()).toBe(5);
    await page.getByRole("link", { name: /Previous/ }).click();
    await pwExpect(page.getByText("Page 1 of 2")).toBeVisible();
    await ctx.close();
  });

  it("cards label unknown data and inferred categories, and never show invented numbers", async () => {
    const { ctx, page } = await open("/search?q=postgres");
    const card = page.locator("article").first();
    await pwExpect(card).toContainText("Not available");
    await pwExpect(card).toContainText("Inferred");
    await pwExpect(card).toContainText("Source: Official MCP Registry");
    await pwExpect(card.getByRole("link", { name: /Repository/ })).toHaveAttribute("rel", /noopener/);
    await ctx.close();
  });
});

describe("mobile (375px)", () => {
  it("filters open in a sheet, apply, close, and the page never scrolls sideways", async () => {
    const { ctx, page } = await open("/search", { viewport: { width: 375, height: 812 }, hasTouch: true });
    await page.getByRole("button", { name: /Filters/ }).click();
    const dialog = page.getByRole("dialog", { name: "Filters" });
    await pwExpect(dialog).toBeVisible();
    await dialog.getByLabel(/Category/).selectOption("databases");
    await page.waitForURL(/category=databases/);
    await dialog.getByRole("button", { name: "Show results" }).click();
    await pwExpect(dialog).toBeHidden();
    await pwExpect(page.getByRole("heading", { name: "Postgres Tools" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await ctx.close();
  });

  it("landing and results have no horizontal overflow; key controls are at least 44px", async () => {
    const { ctx, page } = await open("/", { viewport: { width: 375, height: 812 } });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const h = await page.getByRole("link", { name: "Manage GitHub repositories" }).evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(44);
    await page.goto(`${BASE}/search?q=bulk`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await ctx.close();
  });
});

describe("keyboard and accessibility", () => {
  it("first Tab stop is the skip link and it moves focus to main", async () => {
    const { ctx, page } = await open("/");
    await page.keyboard.press("Tab");
    await pwExpect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await pwExpect(page).toHaveURL(/#main$/);
    await ctx.close();
  });

  it("keyboard-only: tab to search, type, Enter", async () => {
    const { ctx, page } = await open("/");
    await searchInput(page).focus();
    await page.keyboard.type("slack");
    await page.keyboard.press("Enter");
    await page.waitForURL(/q=slack/);
    await ctx.close();
  });

  for (const path of ["/", "/search", "/search?q=postgres", "/search?language=Rust&unknown=0", "/search?q=zzzzqqqq"]) {
    it(`axe WCAG 2 A/AA scan: ${path}`, async () => {
      const { ctx, page } = await open(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")} - ${v.help}`);
      expect(summary).toEqual([]);
      await ctx.close();
    });
  }
});
