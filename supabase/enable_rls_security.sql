-- ============================================================================
-- AKTIFKAN RLS & TUTUP AKSES LANGSUNG DARI BROWSER (UNTUK PRODUKSI PUBLIK)
-- Jalankan script ini di Supabase Studio -> SQL Editor setelah Anda menambahkan
-- SUPABASE_SERVICE_ROLE_KEY di Cloudflare Workers Secrets.
-- ============================================================================

alter table public.admin_settings enable row level security;
alter table public.app_users enable row level security;
alter table public.procurement_requests enable row level security;
alter table public.procurement_items enable row level security;
alter table public.procurement_mengetahui enable row level security;
alter table public.procurement_attachments enable row level security;

-- Cabut akses tabel dari role anon & authenticated (karena semua akses
-- sekarang melalui API Server Cloudflare Worker memakai service_role key)
revoke all on all tables in schema public from anon, authenticated;

-- Pastikan role service_role tetap memiliki akses penuh di schema public
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
