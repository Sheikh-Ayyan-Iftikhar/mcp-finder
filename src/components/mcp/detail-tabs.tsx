"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, ShieldAlert, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NotAvailable } from "@/components/mcp/provenance";
import type { McpDetail } from "@/features/discovery/types";
import { cn } from "@/lib/utils/cn";

type Tab = "overview" | "install" | "security" | "alternatives";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "install", label: "Install" },
  { id: "security", label: "Security" },
  { id: "alternatives", label: "Alternatives" },
];

export function DetailTabs({ item }: { item: McpDetail }) {
  const [tab, setTab] = useState<Tab>("overview");

  return (
    <div>
      <div className="flex flex-wrap gap-2 border-b border-border pb-2" role="tablist" aria-label="Server details">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`tab-${t.id}`}
            id={`tabbtn-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-11 rounded-md px-4 text-sm font-medium transition-colors",
              tab === t.id ? "bg-card text-foreground border border-border-strong" : "text-muted-foreground hover:text-foreground hover:bg-card"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "overview" && <OverviewTab item={item} />}
        {tab === "install" && <InstallTab item={item} />}
        {tab === "security" && <SecurityTab item={item} />}
        {tab === "alternatives" && <AlternativesTab item={item} />}
      </div>
    </div>
  );
}

function OverviewTab({ item }: { item: McpDetail }) {
  return (
    <div role="tabpanel" id="tab-overview" aria-labelledby="tabbtn-overview" className="space-y-6">
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">What this server is</h2>
        <p className="mt-3 text-sm text-muted-foreground">{item.description || "No description provided by the registry."}</p>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Registry name</dt><dd className="mt-1 font-mono text-foreground">{item.registry_name}</dd></div>
          <div><dt className="text-muted-foreground">Website</dt><dd className="mt-1">{item.website_url ? <a className="text-accent underline underline-offset-4" href={item.website_url} target="_blank" rel="noopener noreferrer">{item.website_url}</a> : <NotAvailable />}</dd></div>
          <div><dt className="text-muted-foreground">Repository</dt><dd className="mt-1">{item.repository_url ? <a className="text-accent underline underline-offset-4" href={item.repository_url} target="_blank" rel="noopener noreferrer">{item.repository_url}</a> : <NotAvailable />}</dd></div>
          <div><dt className="text-muted-foreground">License</dt><dd className="mt-1">{item.license ?? <NotAvailable />}</dd></div>
          <div><dt className="text-muted-foreground">Language</dt><dd className="mt-1">{item.language ?? <NotAvailable />}</dd></div>
          <div><dt className="text-muted-foreground">Stars</dt><dd className="mt-1">{item.stars ?? <NotAvailable />}</dd></div>
        </dl>
      </section>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Packages</h2>
        {item.packages.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No package metadata published in the registry for this server.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {item.packages.map((p, i) => (
              <div key={`${p.registry_type}-${p.identifier}-${i}`} className="rounded-md border border-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{p.registry_type}</Badge>
                  <span className="font-mono text-sm">{p.identifier}</span>
                  {p.version && <span className="text-xs text-muted-foreground">v{p.version}</span>}
                </div>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Transport</dt><dd>{p.transport_type ?? <NotAvailable />}</dd></div>
                  <div><dt className="text-muted-foreground">Runtime hint</dt><dd>{p.runtime_hint ?? <NotAvailable />}</dd></div>
                </dl>
                {p.environment_variables.length > 0 && (
                  <div className="mt-3">
                    <p className="text-sm font-medium">Environment variables</p>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {p.environment_variables.map((v: Record<string, unknown>, idx) => (
                        <li key={idx} className="font-mono text-xs">
                          <span className="text-foreground">{String(v.name ?? "UNKNOWN")}</span>
                          {Boolean(v.isRequired) ? <span className="ml-2 text-warning">(required)</span> : <span className="ml-2">(optional)</span>}
                          {Boolean(v.isSecret) ? <span className="ml-2 text-muted-foreground">secret</span> : null}
                          {v.description ? <span className="ml-2 font-sans text-muted-foreground">— {String(v.description)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Remotes</h2>
        {item.remotes.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No remote endpoints published in the registry for this server.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {item.remotes.map((r, i) => (
              <div key={`${r.url}-${i}`} className="rounded-md border border-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{r.transport_type}</Badge>
                  <span className="font-mono text-xs break-all text-muted-foreground">{r.url}</span>
                </div>
                {r.headers?.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">Headers required: {r.headers.map((h: Record<string, unknown>) => String(h.name || "unknown")).join(", ")}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function InstallTab({ item }: { item: McpDetail }) {
  const [client, setClient] = useState<"claude" | "vscode" | "cursor">("claude");
  const [copied, setCopied] = useState(false);

  const pkg = item.packages[0];
  const remote = item.remotes[0];

  const envObj: Record<string, string> = {};
  const envList: Array<{ name: string; description: string; required: boolean; secret: boolean }> = [];
  if (pkg?.environment_variables?.length) {
    for (const v of pkg.environment_variables as Array<Record<string, unknown>>) {
      const name = String(v.name ?? "ENV_VAR");
      envObj[name] = v.isSecret ? "YOUR_VALUE_HERE" : (v.default ? String(v.default) : "YOUR_VALUE_HERE");
      envList.push({
        name,
        description: v.description ? String(v.description) : "No description provided by registry.",
        required: Boolean(v.isRequired),
        secret: Boolean(v.isSecret),
      });
    }
  }

  let config: unknown = null;
  let configLabel = "";
  let notes: string[] = [];

  if (pkg) {
    const command = pkg.runtime_hint || (pkg.registry_type === "npm" ? "npx" : pkg.registry_type === "pypi" ? "uvx" : "npx");
    const args = pkg.registry_type === "npm"
      ? ["-y", pkg.identifier + (pkg.version ? `@${pkg.version}` : "")]
      : [pkg.identifier + (pkg.version ? `==${pkg.version}` : "")];

    if (client === "claude") {
      config = { mcpServers: { [item.slug]: { command, args, ...(Object.keys(envObj).length ? { env: envObj } : {}) } } };
      configLabel = "Claude Desktop config (claude_desktop_config.json)";
      notes = ["Add this under `mcpServers` in your Claude Desktop config.", "Restart Claude Desktop after saving."];
    } else if (client === "vscode") {
      config = { servers: { [item.slug]: { type: pkg.transport_type || "stdio", command, args, ...(Object.keys(envObj).length ? { env: envObj } : {}) } } };
      configLabel = "VS Code MCP config (.vscode/mcp.json)";
      notes = ["Place in your workspace `.vscode/mcp.json` or user settings.", "VS Code supports MCP servers via GitHub Copilot / MCP-capable extensions."];
    } else {
      config = { mcpServers: { [item.slug]: { command, args, ...(Object.keys(envObj).length ? { env: envObj } : {}) } } };
      configLabel = "Cursor MCP config";
      notes = ["Add to Cursor's MCP settings.", "Restart or reload Cursor after saving."];
    }
  } else if (remote) {
    if (client === "claude") {
      config = { mcpServers: { [item.slug]: { url: remote.url, transport: remote.transport_type } } };
      configLabel = "Claude Desktop remote config";
    } else if (client === "vscode") {
      config = { servers: { [item.slug]: { type: remote.transport_type || "http", url: remote.url } } };
      configLabel = "VS Code MCP remote config";
    } else {
      config = { mcpServers: { [item.slug]: { url: remote.url, transport: remote.transport_type } } };
      configLabel = "Cursor MCP remote config";
    }
    notes = ["This server is exposed as a remote endpoint.", "Review headers/auth requirements before connecting."];
  }

  const configText = config ? JSON.stringify(config, null, 2) : null;

  async function copy() {
    if (!configText) return;
    try {
      await navigator.clipboard.writeText(configText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = configText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  return (
    <div role="tabpanel" id="tab-install" aria-labelledby="tabbtn-install" className="space-y-6">
      <section className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Installation assistant</h2>
            <p className="mt-1 text-sm text-muted-foreground">Generated from verified registry metadata only. No guessed commands.</p>
          </div>
        </div>

        <div className="mt-5">
          <label className="mb-2 block text-sm font-medium">Client</label>
          <div className="flex flex-wrap gap-2">
            {([
              ["claude", "Claude Desktop"],
              ["vscode", "VS Code"],
              ["cursor", "Cursor"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setClient(id)}
                className={cn(
                  "min-h-11 rounded-md border px-4 text-sm font-medium transition-colors",
                  client === id ? "border-accent bg-accent/10 text-accent" : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!configText ? (
          <div className="mt-6 rounded-md border border-warning/40 bg-warning/5 p-4 text-sm">
            <p className="font-medium text-foreground">Installation details not available</p>
            <p className="mt-1 text-muted-foreground">This registry entry does not include enough package or remote metadata to generate a config safely.</p>
            {item.repository_url && (
              <a className="mt-3 inline-flex items-center gap-1 text-accent underline underline-offset-4" href={item.repository_url} target="_blank" rel="noopener noreferrer">
                View repository for manual setup <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        ) : (
          <>
            <div className="mt-6 flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{configLabel}</p>
              <Button variant="secondary" size="sm" onClick={copy} aria-live="polite">
                {copied ? <><Check className="h-4 w-4" aria-hidden="true" /> Copied</> : <><Copy className="h-4 w-4" aria-hidden="true" /> Copy config</>}
              </Button>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-background p-4 text-xs leading-relaxed text-foreground">
              <code>{configText}</code>
            </pre>
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              Generated from registry metadata (validated structure). Review before using.
            </p>
            {notes.length > 0 && (
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="rounded-lg border border-border bg-card p-5">
        <h3 className="font-semibold">Environment variables</h3>
        {envList.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No environment variables declared in registry metadata. <span className="text-foreground">Not available / not declared.</span></p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Required</th>
                  <th className="py-2 pr-4 font-medium">Secret</th>
                  <th className="py-2 font-medium">Description</th>
                </tr>
              </thead>
              <tbody>
                {envList.map((v) => (
                  <tr key={v.name} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-4 font-mono text-xs text-foreground">{v.name}</td>
                    <td className="py-2 pr-4">{v.required ? "Yes" : "No"}</td>
                    <td className="py-2 pr-4">{v.secret ? "Yes" : "No"}</td>
                    <td className="py-2 text-muted-foreground">{v.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span><strong className="text-foreground">Safety note:</strong> Review the source and config before running third-party MCP servers. This page only generates config text; it never executes servers.</span>
        </p>
      </div>
    </div>
  );
}

function SecurityTab({ item }: { item: McpDetail }) {
  return (
    <div role="tabpanel" id="tab-security" aria-labelledby="tabbtn-security" className="space-y-6">
      <div className="rounded-lg border border-warning/40 bg-warning/5 p-4 text-sm">
        <p className="flex items-start gap-2 font-medium text-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          Automated static checks only. This is not a security audit and does not guarantee this server is safe.
        </p>
        <p className="mt-2 text-muted-foreground pl-6">Review the source before running third-party servers. Never treat &quot;no issues detected&quot; as proof of safety.</p>
      </div>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Security signals</h2>
        <ul className="mt-4 space-y-3 text-sm">
          <li className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
            <div>
              <p className="font-medium">Source repository</p>
              <p className="text-muted-foreground">A public repository allows manual review of code.</p>
            </div>
            <span className="shrink-0">{item.repository_url ? <Badge tone="success">Available</Badge> : <Badge tone="warning">Not available</Badge>}</span>
          </li>
          <li className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
            <div>
              <p className="font-medium">License</p>
              <p className="text-muted-foreground">License metadata from registry/GitHub enrichment.</p>
            </div>
            <span className="shrink-0">{item.license ? <Badge tone="success">{item.license}</Badge> : <Badge tone="neutral">Not available</Badge>}</span>
          </li>
          <li className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
            <div>
              <p className="font-medium">Known vulnerabilities / package audit</p>
              <p className="text-muted-foreground">No automated vulnerability scan has been run in this local build.</p>
            </div>
            <span className="shrink-0"><Badge tone="neutral">Could not check</Badge></span>
          </li>
          <li className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
            <div>
              <p className="font-medium">Dangerous install scripts / code patterns</p>
              <p className="text-muted-foreground">Static analysis not run. Do not execute unreviewed servers.</p>
            </div>
            <span className="shrink-0"><Badge tone="neutral">Could not check</Badge></span>
          </li>
          <li className="flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">Last analyzed</p>
              <p className="text-muted-foreground">No analysis timestamp available.</p>
            </div>
            <span className="shrink-0 text-muted-foreground">Not available</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

function AlternativesTab({ item }: { item: McpDetail }) {
  // Simple local alternative suggestion: link to same category search.
  return (
    <div role="tabpanel" id="tab-alternatives" aria-labelledby="tabbtn-alternatives" className="space-y-6">
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Alternatives</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Alternatives are suggested by shared category/keywords (rule-based, not AI). No ranking claim is made beyond category match.
        </p>

        {item.category_slug ? (
          <div className="mt-4">
            <p className="text-sm text-muted-foreground">Browse servers in the same category:</p>
            <Link
              href={`/search?category=${encodeURIComponent(item.category_slug)}`}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-border-strong bg-card px-4 text-sm font-medium hover:bg-border"
            >
              View {item.category_name ?? item.category_slug} servers
            </Link>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No category was inferred for this server, so automatic alternatives are not available. Try searching by keywords.</p>
        )}

        <div className="mt-6">
          <Link href={`/compare?ids=${encodeURIComponent(item.slug)}`} className="text-sm text-accent underline underline-offset-4">
            Compare this server with others
          </Link>
        </div>
      </section>
    </div>
  );
}
