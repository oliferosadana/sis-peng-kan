-- Tabel Log Aktivitas User (untuk audit trail di halaman Admin)
create table if not exists public.user_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.app_users(id) on delete set null,
  username text not null,
  user_name text not null,
  role_id text not null,
  category text not null,
  action text not null,
  description text not null,
  target_id text,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_activity_logs_created_at
  on public.user_activity_logs(created_at desc);

create index if not exists idx_user_activity_logs_category
  on public.user_activity_logs(category);
