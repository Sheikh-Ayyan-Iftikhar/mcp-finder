-- Row Level Security and function privileges (Supabase roles: anon, authenticated, service_role).
-- Public catalog data is readable; all writes go through the service role (sync job) only.

alter table mcp_categories enable row level security;
alter table mcps enable row level security;
alter table mcp_repositories enable row level security;
alter table mcp_packages enable row level security;
alter table mcp_remotes enable row level security;
alter table mcp_sources enable row level security;
alter table sync_state enable row level security;
alter table sync_runs enable row level security;

create policy categories_public_read on mcp_categories for select to anon, authenticated using (true);
create policy mcps_public_read on mcps for select to anon, authenticated using (status <> 'deleted');
create policy repos_public_read on mcp_repositories for select to anon, authenticated
  using (exists (select 1 from mcps m where m.id = mcp_id and m.status <> 'deleted'));
create policy packages_public_read on mcp_packages for select to anon, authenticated
  using (exists (select 1 from mcps m where m.id = mcp_id and m.status <> 'deleted'));
create policy remotes_public_read on mcp_remotes for select to anon, authenticated
  using (exists (select 1 from mcps m where m.id = mcp_id and m.status <> 'deleted'));
create policy sources_public_read on mcp_sources for select to anon, authenticated
  using (exists (select 1 from mcps m where m.id = mcp_id and m.status <> 'deleted'));
-- sync_state and sync_runs: no public policy; only service_role (bypasses RLS) can read or write.

revoke all on function upsert_registry_entry(jsonb) from public, anon, authenticated;
grant execute on function upsert_registry_entry(jsonb) to service_role;
grant execute on function search_mcps(text, text, text, text, text, boolean, text, integer, integer) to anon, authenticated;
grant execute on function suggest_mcps(text, integer) to anon, authenticated;
grant execute on function filter_options() to anon, authenticated;
