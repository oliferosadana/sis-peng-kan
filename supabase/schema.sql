-- ============================================================================
-- Skema Database Sistem Pengajuan & Pengadaan Kantor (Supabase Self-Hosted)
-- Jalankan script ini di SQL Editor pada Supabase Studio Self-Hosted Anda.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Pengaturan Dinamis Admin (Singleton ID = 'default')
create table if not exists public.admin_settings (
  id text primary key default 'default',
  default_city text not null default 'Balikpapan',
  letter_number_prefix text not null default 'REQ',
  default_recipient_name text not null default 'Bapak Eko Agung Suprobo',
  default_recipient_title text not null default 'Area Manager Kalimantan (A6)',
  letterhead_url text,
  divisions jsonb not null default '["Marketing & Promotion (A6)", "Operasional", "Finance", "HR & GA", "IT & Sistem"]'::jsonb,
  pemohon_config jsonb not null default '{"label":"Pemohon","defaultName":"Lutfi Nur Abdurahman","signatureHeading":"Diajukan Oleh,"}'::jsonb,
  area_manager_config jsonb not null default '{"label":"Area Manager","defaultName":"Eko Agung Suprobo","letterSubtitle":"Area Manager (A6)","signatureHeading":"Menyetujui,"}'::jsonb,
  mengetahui_options jsonb not null default '[
    {"id":"SPV_MARKETING","label":"SPV Marketing","defaultName":"M. Aulia Rahman","letterSubtitle":"Area SPV Marketing (A6)","signatureHeading":"Mengetahui,"},
    {"id":"SPV_FINANCE","label":"SPV Finance","defaultName":"Fahreza Ramadanu","letterSubtitle":"Area SPV FA (A6)","signatureHeading":"Mengetahui,"},
    {"id":"SPV_OPERASIONAL","label":"SPV Operasional","defaultName":"Hendrik Saputra","letterSubtitle":"Area SPV Operasional (A6)","signatureHeading":"Mengetahui,"},
    {"id":"SPV_HRGA","label":"SPV HR & GA","defaultName":"Dewi Anggraini","letterSubtitle":"Area SPV HR & GA (A6)","signatureHeading":"Mengetahui,"}
  ]'::jsonb,
  waha_config jsonb not null default '{"enabled":false,"baseUrl":"","apiKey":"","sessionName":"default","notifyOnCreated":true,"notifyOnMengetahuiSigned":true,"notifyOnApproved":true,"notifyOnRevision":true,"notifyOnRejected":true,"notifyOnCancelled":true}'::jsonb,
  ai_config jsonb not null default '{"enabled":false,"baseUrl":"","apiKey":"","model":"gemini-2.5-flash"}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.admin_settings (id) values ('default')
on conflict (id) do nothing;

-- 2. Akun Pengguna (Dikelola oleh Admin)
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text not null unique,
  password_hash text not null,
  role_id text not null, -- 'PEMOHON' | 'AREA_MANAGER' | 'ADMIN' | mengetahui_options.id
  division text not null,
  whatsapp_number text,
  ai_enabled boolean not null default false,
  saved_signature_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Seed akun awal (ubah password setelah login pertama)
insert into public.app_users (name, username, password_hash, role_id, division) values
  ('Administrator', 'admin', '123', 'ADMIN', 'IT & Sistem'),
  ('Lutfi Nur Abdurahman', 'lutfi', '123', 'PEMOHON', 'Marketing & Promotion (A6)'),
  ('Rizky Maulana', 'rizky', '123', 'PEMOHON', 'Operasional'),
  ('M. Aulia Rahman', 'aulia', '123', 'SPV_MARKETING', 'Marketing & Promotion (A6)'),
  ('Fahreza Ramadanu', 'fahreza', '123', 'SPV_FINANCE', 'Finance'),
  ('Hendrik Saputra', 'hendrik', '123', 'SPV_OPERASIONAL', 'Operasional'),
  ('Eko Agung Suprobo', 'eko', '123', 'AREA_MANAGER', 'Manajemen Area (A6)')
on conflict (username) do nothing;

-- 3. Pengajuan Pengadaan
create table if not exists public.procurement_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null,
  city text not null default 'Balikpapan',
  letter_date timestamptz not null default now(),
  recipient_name text not null,
  recipient_title text not null,
  title text not null,
  requester_id uuid references public.app_users(id) on delete set null,
  requester_name text not null,
  division text not null,
  purpose text not null,
  show_purpose_in_table boolean not null default true,
  opening_greeting text default 'Dengan Hormat,',
  intro_paragraph text,
  closing_paragraph text,
  custom_table jsonb,
  total_amount numeric(15, 2) not null default 0,
  status text not null default 'PENDING' check (status in ('PENDING','REVISION','APPROVED','REJECTED','CANCELLED','PURCHASED')),
  rejection_reason text,
  rejected_by text,
  revision_note text,
  revision_by text,
  cancelled_reason text,
  cancelled_by text,
  cancelled_at timestamptz,
  requester_signature jsonb not null,
  approval_mode text not null default 'SEQUENTIAL' check (approval_mode in ('SEQUENTIAL','PARALLEL')),
  signature_layout text not null default 'AUTO',
  external_signers jsonb not null default '[]'::jsonb,
  area_manager_signature jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_procurement_requests_status on public.procurement_requests(status);
create index if not exists idx_procurement_requests_requester on public.procurement_requests(requester_id);
create index if not exists idx_procurement_requests_created_at on public.procurement_requests(created_at desc);

-- 4. Rincian Barang / Jasa
create table if not exists public.procurement_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  sort_order integer not null default 0,
  name text not null,
  quantity integer not null default 1,
  unit text not null default 'pcs',
  estimated_price numeric(15, 2) not null default 0
);

create index if not exists idx_procurement_items_request on public.procurement_items(request_id);

-- 5. Daftar Pihak Mengetahui per Pengajuan (Berurutan)
create table if not exists public.procurement_mengetahui (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  sort_order integer not null default 0,
  role_id text not null,
  role_label text not null,
  subtitle text not null,
  default_name text not null,
  category text not null default 'MENGETAHUI',
  signature jsonb
);

create index if not exists idx_procurement_mengetahui_request on public.procurement_mengetahui(request_id);

-- 6. Lampiran (Gambar / PDF)
create table if not exists public.procurement_attachments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  name text not null,
  mime_type text not null,
  size_bytes integer not null default 0,
  file_url text not null,
  width integer,
  height integer,
  rendered_pages jsonb,
  uploaded_at timestamptz not null default now()
);

create index if not exists idx_procurement_attachments_request on public.procurement_attachments(request_id);

-- 7. Trigger otomatis untuk updated_at
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_procurement_requests_updated_at on public.procurement_requests;
create trigger trg_procurement_requests_updated_at
  before update on public.procurement_requests
  for each row execute function public.set_updated_at();

-- 8. Storage Bucket untuk Tanda Tangan, Kop Surat, dan Lampiran
insert into storage.buckets (id, name, public)
values ('procurement-files', 'procurement-files', true)
on conflict (id) do nothing;

-- 9. Log Aktivitas User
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
