-- ============================================================================
-- Migrasi: Tambahkan kolom approval_mode ('SEQUENTIAL' | 'PARALLEL')
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.procurement_requests
  add column if not exists approval_mode text not null default 'SEQUENTIAL';
