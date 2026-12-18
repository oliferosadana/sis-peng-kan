-- Tambahkan kolom category pada procurement_mengetahui agar user SPV/sistem bisa dipilih sebagai Mengetahui atau Menyetujui
alter table public.procurement_mengetahui
  add column if not exists category text not null default 'MENGETAHUI';
