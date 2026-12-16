-- ============================================================================
-- Migrasi: Tambahkan kolom external_signers di tabel procurement_requests
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.procurement_requests
  add column if not exists external_signers jsonb not null default '[]'::jsonb;
