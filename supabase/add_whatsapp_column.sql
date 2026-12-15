-- ============================================================================
-- Migrasi: Tambahkan kolom nomor WhatsApp pada tabel app_users
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.app_users
  add column if not exists whatsapp_number text;
