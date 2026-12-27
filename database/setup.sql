-- Songs Away: shared trips and meet-up invites. Run once in Supabase, under SQL Editor.
-- Every row is encrypted before it gets here, and deleted after it expires.
create table if not exists public.songs_away (
  id text primary key,
  data text not null,
  version integer not null default 1,
  expires_at timestamptz not null
);
create index if not exists songs_away_expires on public.songs_away (expires_at);

-- Only the app's own server can read or change it. Browsers can't.
alter table public.songs_away enable row level security;
revoke all on public.songs_away from anon, authenticated;
grant select, insert, update, delete on public.songs_away to service_role;
