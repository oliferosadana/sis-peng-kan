# Panduan Deploy Produksi Aman: Cloudflare Workers + Supabase Self-Hosted

Aplikasi ini menggunakan arsitektur **Server-Side API Routes** di Cloudflare Workers:
- Browser **tidak pernah** mengakses database Supabase secara langsung.
- Password di-hash menggunakan **PBKDF2-SHA256** (100.000 iterasi).
- Sesi login disimpan dalam **Signed `HttpOnly` Cookie (`HMAC-SHA256`)**.

---

## 1. Persiapan Database & Keamanan RLS di Supabase Self-Hosted

1. Jalankan [`supabase/schema.sql`](./supabase/schema.sql) di **SQL Editor** Supabase Studio.
2. Setelah itu, jalankan [`supabase/enable_rls_security.sql`](./supabase/enable_rls_security.sql) untuk **mengaktifkan RLS** dan menutup akses langsung dari `anon` key browser (menghilangkan status `UNRESTRICTED`).

---

## 2. Pengaturan Variables & Secrets di Cloudflare Workers

Di **Cloudflare Dashboard → Workers & Pages → (Worker Anda) → Settings → Variables and Secrets**, tambahkan:

- `SUPABASE_URL` (atau `NEXT_PUBLIC_SUPABASE_URL`): `https://supabase-pengajuan.146.235.22.182.sslip.io`
- `SUPABASE_SERVICE_ROLE_KEY` (**Secret**): *Service Role Key* dari Supabase Self-Hosted Anda *(wajib agar server bisa membaca/menulis tabel saat RLS aktif)*.
- `SESSION_SECRET` (**Secret**): string acak panjang (minimal 32 karakter) untuk menandatangani cookie sesi login.

---

## 3. Ganti Password Default

Login pertama kali dengan `admin` / `123`, lalu segera ubah password default semua akun uji coba di database atau buat akun baru yang aman melalui Panel Admin (`/admin`).
