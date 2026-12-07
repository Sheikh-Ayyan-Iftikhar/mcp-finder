-- MCP Discovery Platform: core catalog, search, and ingestion functions.
-- Applies to Supabase (PostgreSQL 15+). No fabricated rows are inserted here.

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------- tables

create table mcp_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table mcps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  registry_name text unique,
  name text not null,
  title text,
  description text,
  version text,
  website_url text,
  status text not null default 'active' check (status in ('active', 'deprecated', 'deleted')),
  category_id uuid references mcp_categories(id) on delete set null,
  -- per-field provenance: { "field": { "provenance": "verified|inferred", "source": "...", "fetched_at": "..." } }
  field_provenance jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '') || ' ' || name), 'A') ||
    setweight(to_tsvector('simple', regexp_replace(coalesce(registry_name, ''), '[./_-]', ' ', 'g')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored
);
create index mcps_search_tsv_idx on mcps using gin (search_tsv);
create index mcps_name_trgm_idx on mcps using gin (name gin_trgm_ops);
create index mcps_registry_name_trgm_idx on mcps using gin (registry_name gin_trgm_ops);
create index mcps_category_idx on mcps (category_id);
create index mcps_status_idx on mcps (status);
create index mcps_source_updated_idx on mcps (source_updated_at desc nulls last);
create index mcps_published_idx on mcps (published_at desc nulls last);

-- External repository, kept separate from MCP identity. Enrichment columns
-- (stars, language, ...) stay NULL until a verified GitHub fetch fills them.
create table mcp_repositories (
  id uuid primary key default gen_random_uuid(),
  mcp_id uuid not null unique references mcps(id) on delete cascade,
  url text not null,
  url_normalized text not null,
  subfolder text,
  host text,
  owner text,
  repo text,
  stars integer,
  forks integer,
  language text,
  license text,
  archived boolean,
  last_commit_at timestamptz,
  enriched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mcp_repositories_url_idx on mcp_repositories (url_normalized, subfolder);
create index mcp_repositories_language_idx on mcp_repositories (lower(language));
create index mcp_repositories_stars_idx on mcp_repositories (stars desc nulls last);

create table mcp_packages (
  id uuid primary key default gen_random_uuid(),
  mcp_id uuid not null references mcps(id) on delete cascade,
  registry_type text not null,
  identifier text not null,
  version text,
  transport_type text,
  runtime_hint text,
  environment_variables jsonb not null default '[]'::jsonb,
  package_arguments jsonb not null default '[]'::jsonb,
  runtime_arguments jsonb not null default '[]'::jsonb,
  unique (mcp_id, registry_type, identifier)
);
create index mcp_packages_transport_idx on mcp_packages (transport_type);

create table mcp_remotes (
  id uuid primary key default gen_random_uuid(),
  mcp_id uuid not null references mcps(id) on delete cascade,
  transport_type text not null,
  url text not null,
  headers jsonb not null default '[]'::jsonb,
  unique (mcp_id, url)
);
create index mcp_remotes_transport_idx on mcp_remotes (transport_type);

-- Source provenance: which source said what, and when we last saw it.
create table mcp_sources (
  id uuid primary key default gen_random_uuid(),
  mcp_id uuid not null references mcps(id) on delete cascade,
  source text not null,
  external_id text not null,
  source_url text,
  source_hash text not null,
  source_updated_at timestamptz,
  fetched_at timestamptz not null default now(),
  unique (source, external_id)
);
create index mcp_sources_mcp_idx on mcp_sources (mcp_id);

create table sync_state (
  source text primary key,
  high_water_mark timestamptz,          -- max registry updatedAt seen (never the local clock)
  resume_cursor text,                   -- set only while a run is unfinished
  resume_updated_since timestamptz,
  status text not null default 'idle',
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text
);

create table sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  mode text not null check (mode in ('full', 'incremental')),
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  fetched integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  unchanged integer not null default 0,
  skipped_invalid integer not null default 0,
  skipped_non_latest integer not null default 0,
  failed integer not null default 0,
  error_summary jsonb not null default '[]'::jsonb
);
create index sync_runs_started_idx on sync_runs (started_at desc);

-- ------------------------------------------------------------ search API

-- Keyword search (full-text + trigram typo tolerance). Works with no AI provider.
-- p_include_unknown: rows whose filtered field is NULL still match ("Not available" is not "no match").
create or replace function search_mcps(
  p_query text default null,
  p_category text default null,
  p_language text default null,
  p_transport text default null,
  p_license text default null,
  p_include_unknown boolean default true,
  p_sort text default 'relevance',
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  slug text,
  name text,
  title text,
  description text,
  status text,
  category_slug text,
  category_name text,
  language text,
  license text,
  stars integer,
  last_commit_at timestamptz,
  repository_url text,
  transports text[],
  registry_types text[],
  source_updated_at timestamptz,
  published_at timestamptz,
  rank real,
  total_count bigint
)
language sql
stable
as $$
  with q as (
    select
      nullif(btrim(p_query), '') as raw,
      case when nullif(btrim(p_query), '') is null then null
           else websearch_to_tsquery('english', btrim(p_query)) end as tsq_and,
      -- Forgiving fallback for natural-language queries: match ANY significant term
      -- (stop words are already dropped by the 'english' config); rows matching all terms rank higher.
      case when nullif(btrim(p_query), '') is null
                or numnode(websearch_to_tsquery('english', btrim(p_query))) = 0 then null
           else to_tsquery('english', replace(websearch_to_tsquery('english', btrim(p_query))::text, ' & ', ' | ')) end as tsq_or
  ),
  base as (
    select
      m.id, m.slug, m.name, m.title, m.description, m.status,
      c.slug as category_slug, c.name as category_name,
      r.language, r.license, r.stars, r.last_commit_at, r.url as repository_url,
      (select coalesce(array_agg(distinct t) filter (where t is not null), '{}')
         from (select pk.transport_type as t from mcp_packages pk where pk.mcp_id = m.id
               union all
               select rm.transport_type from mcp_remotes rm where rm.mcp_id = m.id) tt) as transports,
      (select coalesce(array_agg(distinct pk.registry_type), '{}')
         from mcp_packages pk where pk.mcp_id = m.id) as registry_types,
      m.source_updated_at, m.published_at,
      case when q.raw is null then 0::real
           else (coalesce(ts_rank_cd(m.search_tsv, q.tsq_or), 0)
                 + case when q.tsq_and is not null and m.search_tsv @@ q.tsq_and then 1.0 else 0 end
                 + greatest(similarity(m.name, q.raw), similarity(coalesce(m.registry_name, ''), q.raw)) * 0.5)::real
      end as rank,
      (q.raw is null
        or (q.tsq_or is not null and m.search_tsv @@ q.tsq_or)
        or similarity(m.name, q.raw) > 0.3
        or word_similarity(q.raw, coalesce(m.registry_name, '')) > 0.45
        or m.name ilike '%' || q.raw || '%') as matches
    from mcps m
    cross join q
    left join mcp_categories c on c.id = m.category_id
    left join mcp_repositories r on r.mcp_id = m.id
    where m.status <> 'deleted'
  ),
  filtered as (
    select b.* from base b
    where b.matches
      and (p_category is null or b.category_slug = p_category
           or (p_include_unknown and b.category_slug is null))
      and (p_language is null or lower(b.language) = lower(p_language)
           or (p_include_unknown and b.language is null))
      and (p_license is null or lower(b.license) = lower(p_license)
           or (p_include_unknown and b.license is null))
      and (p_transport is null or p_transport = any (b.transports)
           or (p_include_unknown and cardinality(b.transports) = 0))
  )
  select
    f.id, f.slug, f.name, f.title, f.description, f.status,
    f.category_slug, f.category_name, f.language, f.license, f.stars,
    f.last_commit_at, f.repository_url, f.transports, f.registry_types,
    f.source_updated_at, f.published_at, f.rank,
    count(*) over () as total_count
  from filtered f
  order by
    case when p_sort = 'popularity' then f.stars end desc nulls last,
    case when p_sort = 'freshness' then coalesce(f.last_commit_at, f.source_updated_at) end desc nulls last,
    case when p_sort = 'newest' then f.published_at end desc nulls last,
    f.rank desc,
    f.name asc,
    f.id asc
  limit greatest(least(p_limit, 100), 1)
  offset greatest(p_offset, 0)
$$;

-- Name-prefix suggestions for the search box (names only, no counts or claims).
create or replace function suggest_mcps(p_query text, p_limit integer default 6)
returns table (slug text, name text, description text)
language sql
stable
as $$
  select m.slug, m.name, m.description
  from mcps m
  where m.status <> 'deleted'
    and length(btrim(coalesce(p_query, ''))) >= 2
    and (m.name ilike '%' || btrim(p_query) || '%'
         or similarity(m.name, btrim(p_query)) > 0.3)
  order by similarity(m.name, btrim(p_query)) desc, m.name asc
  limit greatest(least(p_limit, 10), 1)
$$;

-- Options for the filter sidebar. Only values that exist in the data.
create or replace function filter_options()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'count', s.n) order by s.n desc, s.name)
      from (select c.slug, c.name, count(*) n from mcps m join mcp_categories c on c.id = m.category_id
            where m.status <> 'deleted' group by c.slug, c.name) s), '[]'::jsonb),
    'languages', coalesce((
      select jsonb_agg(jsonb_build_object('value', s.v, 'count', s.n) order by s.n desc, s.v)
      from (select r.language v, count(*) n from mcp_repositories r join mcps m on m.id = r.mcp_id
            where r.language is not null and m.status <> 'deleted' group by r.language) s), '[]'::jsonb),
    'transports', coalesce((
      select jsonb_agg(jsonb_build_object('value', s.v, 'count', s.n) order by s.n desc, s.v)
      from (select t v, count(distinct x.id) n from (
              select pk.mcp_id id, pk.transport_type t from mcp_packages pk
              union all select rm.mcp_id, rm.transport_type from mcp_remotes rm) x
            join mcps m on m.id = x.id
            where t is not null and m.status <> 'deleted' group by t) s), '[]'::jsonb),
    'licenses', coalesce((
      select jsonb_agg(jsonb_build_object('value', s.v, 'count', s.n) order by s.n desc, s.v)
      from (select r.license v, count(*) n from mcp_repositories r join mcps m on m.id = r.mcp_id
            where r.license is not null and m.status <> 'deleted' group by r.license) s), '[]'::jsonb),
    'total', (select count(*) from mcps where status <> 'deleted')
  )
$$;

-- --------------------------------------------------------- ingestion API

-- Atomic, idempotent upsert of one validated registry entry.
-- Payload is built by src/lib/registry/normalize.ts (already Zod-validated).
-- Never deletes. A payload that fails validation never reaches this function.
create or replace function upsert_registry_entry(payload jsonb)
returns jsonb
language plpgsql
as $$
declare
  v_name text := payload->>'registry_name';
  v_source text := payload#>>'{source,name}';
  v_ext text := payload#>>'{source,external_id}';
  v_hash text := payload#>>'{source,source_hash}';
  v_mcp_id uuid;
  v_existing_hash text;
  v_slug text := payload->>'slug';
  v_try int := 1;
  v_cat uuid;
  v_action text;
  v_prov jsonb;
  v_pkg jsonb;
  v_rem jsonb;
begin
  if v_name is null or v_source is null or v_ext is null or v_hash is null then
    raise exception 'invalid payload: registry_name and source fields are required';
  end if;

  select s.mcp_id, s.source_hash into v_mcp_id, v_existing_hash
  from mcp_sources s where s.source = v_source and s.external_id = v_ext;

  if v_mcp_id is not null and v_existing_hash = v_hash then
    update mcp_sources set fetched_at = now() where source = v_source and external_id = v_ext;
    return jsonb_build_object('action', 'unchanged', 'id', v_mcp_id);
  end if;

  if v_mcp_id is null then
    select id into v_mcp_id from mcps where registry_name = v_name;
  end if;

  if payload->>'category_slug' is not null then
    select id into v_cat from mcp_categories where slug = payload->>'category_slug';
  end if;

  v_prov := coalesce(payload->'field_provenance', '{}'::jsonb);

  if v_mcp_id is null then
    while exists (select 1 from mcps where slug = v_slug) loop
      v_try := v_try + 1;
      v_slug := (payload->>'slug') || '-' || v_try;
    end loop;
    insert into mcps (slug, registry_name, name, title, description, version, website_url, status,
                      category_id, field_provenance, published_at, source_updated_at)
    values (v_slug, v_name, payload->>'name', payload->>'title', payload->>'description',
            payload->>'version', payload->>'website_url', coalesce(payload->>'status', 'active'),
            v_cat, v_prov, (payload->>'published_at')::timestamptz, (payload->>'source_updated_at')::timestamptz)
    returning id into v_mcp_id;
    v_action := 'inserted';
  else
    update mcps set
      registry_name = v_name,
      name = payload->>'name',
      title = payload->>'title',
      description = payload->>'description',
      version = payload->>'version',
      website_url = payload->>'website_url',
      status = coalesce(payload->>'status', 'active'),
      category_id = v_cat,
      field_provenance = v_prov,
      published_at = coalesce((payload->>'published_at')::timestamptz, published_at),
      source_updated_at = (payload->>'source_updated_at')::timestamptz,
      updated_at = now()
    where id = v_mcp_id;
    v_action := 'updated';
  end if;

  -- packages / remotes: replaced as a set inside this transaction
  delete from mcp_packages where mcp_id = v_mcp_id;
  for v_pkg in select * from jsonb_array_elements(coalesce(payload->'packages', '[]'::jsonb)) loop
    insert into mcp_packages (mcp_id, registry_type, identifier, version, transport_type, runtime_hint,
                              environment_variables, package_arguments, runtime_arguments)
    values (v_mcp_id, v_pkg->>'registry_type', v_pkg->>'identifier', v_pkg->>'version',
            v_pkg->>'transport_type', v_pkg->>'runtime_hint',
            coalesce(v_pkg->'environment_variables', '[]'::jsonb),
            coalesce(v_pkg->'package_arguments', '[]'::jsonb),
            coalesce(v_pkg->'runtime_arguments', '[]'::jsonb))
    on conflict (mcp_id, registry_type, identifier) do nothing;
  end loop;

  delete from mcp_remotes where mcp_id = v_mcp_id;
  for v_rem in select * from jsonb_array_elements(coalesce(payload->'remotes', '[]'::jsonb)) loop
    insert into mcp_remotes (mcp_id, transport_type, url, headers)
    values (v_mcp_id, v_rem->>'transport_type', v_rem->>'url', coalesce(v_rem->'headers', '[]'::jsonb))
    on conflict (mcp_id, url) do nothing;
  end loop;

  -- repository identity only; enrichment columns are never overwritten here
  if payload->'repository' is not null and payload#>>'{repository,url_normalized}' is not null then
    insert into mcp_repositories (mcp_id, url, url_normalized, subfolder, host, owner, repo)
    values (v_mcp_id, payload#>>'{repository,url}', payload#>>'{repository,url_normalized}',
            payload#>>'{repository,subfolder}', payload#>>'{repository,host}',
            payload#>>'{repository,owner}', payload#>>'{repository,repo}')
    on conflict (mcp_id) do update set
      url = excluded.url, url_normalized = excluded.url_normalized, subfolder = excluded.subfolder,
      host = excluded.host, owner = excluded.owner, repo = excluded.repo, updated_at = now();
  else
    delete from mcp_repositories where mcp_id = v_mcp_id and enriched_at is null;
  end if;

  insert into mcp_sources (mcp_id, source, external_id, source_url, source_hash, source_updated_at, fetched_at)
  values (v_mcp_id, v_source, v_ext, payload#>>'{source,source_url}', v_hash,
          (payload->>'source_updated_at')::timestamptz, now())
  on conflict (source, external_id) do update set
    mcp_id = excluded.mcp_id, source_url = excluded.source_url, source_hash = excluded.source_hash,
    source_updated_at = excluded.source_updated_at, fetched_at = now();

  return jsonb_build_object('action', v_action, 'id', v_mcp_id);
end;
$$;

-- Category taxonomy (labels only, not MCP records).
insert into mcp_categories (slug, name, description) values
  ('developer-tools', 'Developer tools', 'Code, repositories, CI and developer workflows'),
  ('databases', 'Databases', 'SQL and NoSQL databases, data warehouses'),
  ('browser-automation', 'Browser automation', 'Browsers, scraping and end-to-end testing'),
  ('search-research', 'Search and research', 'Web search, documentation and knowledge retrieval'),
  ('communication', 'Communication', 'Chat, email and messaging platforms'),
  ('productivity', 'Productivity', 'Notes, tasks, calendars and documents'),
  ('cloud-devops', 'Cloud and DevOps', 'Cloud providers, infrastructure and deployment'),
  ('data-analytics', 'Data and analytics', 'Analytics, BI, finance and data processing'),
  ('ai-ml', 'AI and ML', 'Models, memory, agents and AI tooling'),
  ('security', 'Security', 'Security scanning and secrets management'),
  ('files-storage', 'Files and storage', 'File systems and object storage'),
  ('media', 'Media and design', 'Images, video, audio and design tools');
