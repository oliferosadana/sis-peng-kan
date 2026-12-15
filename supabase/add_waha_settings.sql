-- ============================================================================
-- Migrasi: Tambahkan kolom pengaturan WAHA Gateway pada tabel admin_settings
-- Jalankan script ini di Supabase Studio -> SQL Editor
-- ============================================================================

alter table public.admin_settings
  add column if not exists waha_config jsonb not null default '{"enabled":false,"baseUrl":"","apiKey":"","sessionName":"default","notifyOnCreated":true,"notifyOnMengetahuiSigned":true,"notifyOnApproved":true,"notifyOnRevision":true,"notifyOnRejected":true,"notifyOnCancelled":true}'::jsonb;
