-- ============================================================================
-- Migrasi: Tambahkan kolom custom_table (tabel bebas Word/Excel) di procurement_requests
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.procurement_requests
  add column if not exists custom_table jsonb;
