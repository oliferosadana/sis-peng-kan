-- Tambahkan konfigurasi 9Router AI Gateway & hak akses AI per user
alter table public.admin_settings
  add column if not exists ai_config jsonb not null default '{"enabled":false,"baseUrl":"","apiKey":"","model":"gemini-2.5-flash"}'::jsonb;

alter table public.app_users
  add column if not exists ai_enabled boolean not null default false;
