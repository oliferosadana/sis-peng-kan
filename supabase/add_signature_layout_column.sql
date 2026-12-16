-- ============================================================================
-- Migrasi: Tambahkan kolom signature_layout ('AUTO' | '1x2' | '1x3' | '1x4' | '2x2' | '2x3' | '2x4')
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.procurement_requests
  add column if not exists signature_layout text not null default 'AUTO';
