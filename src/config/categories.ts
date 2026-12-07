/**
 * Rule-based category inference. The official registry has no category field, so any
 * category assigned here is stored and shown as "Inferred", never as verified.
 * First matching rule wins; order matters.
 */
export interface CategoryRule {
  slug: string;
  keywords: string[];
}

export const CATEGORY_RULES: CategoryRule[] = [
  { slug: "browser-automation", keywords: ["browser", "playwright", "puppeteer", "selenium", "scrape", "scraping", "crawl", "web automation"] },
  { slug: "databases", keywords: ["postgres", "postgresql", "mysql", "sqlite", "mongodb", "redis", "database", "sql", "supabase", "snowflake", "bigquery", "clickhouse", "elasticsearch"] },
  { slug: "developer-tools", keywords: ["github", "gitlab", "git", "repository", "repositories", "pull request", "code", "debug", "lint", "ci/cd", "sdk", "api client", "jira", "sentry"] },
  { slug: "communication", keywords: ["slack", "discord", "email", "gmail", "telegram", "whatsapp", "teams", "sms", "chat"] },
  { slug: "cloud-devops", keywords: ["aws", "azure", "gcp", "google cloud", "kubernetes", "docker", "terraform", "cloudflare", "vercel", "devops", "deploy"] },
  { slug: "search-research", keywords: ["search", "documentation", "docs", "research", "wikipedia", "arxiv", "web search"] },
  { slug: "files-storage", keywords: ["filesystem", "file system", "files", "s3", "storage", "google drive", "dropbox"] },
  { slug: "productivity", keywords: ["notion", "calendar", "todo", "tasks", "notes", "obsidian", "airtable", "trello", "asana", "linear"] },
  { slug: "data-analytics", keywords: ["analytics", "dashboard", "finance", "stock", "excel", "csv", "metrics", "bi "] },
  { slug: "ai-ml", keywords: ["llm", "memory", "embedding", "agent", "openai", "anthropic", "hugging face", "model", "vector"] },
  { slug: "security", keywords: ["security", "vulnerability", "secret", "scanner", "cve", "auth"] },
  { slug: "media", keywords: ["image", "video", "audio", "figma", "design", "music", "youtube", "photo"] },
];
