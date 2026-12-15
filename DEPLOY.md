# Panduan Deploy via GitHub → Cloudflare Workers + Supabase Self-Hosted

Proyek ini sudah dikonfigurasi untuk **deploy otomatis lewat GitHub** ke **Cloudflare Workers** menggunakan `@opennextjs/cloudflare` dan **Supabase Self-Hosted**.

---

## 1. Persiapan Database Supabase Self-Hosted

1. Buka **Supabase Studio** pada server self-hosted Anda.
2. Masuk ke **SQL Editor** → **New query**.
3. Jalankan isi file [`supabase/schema.sql`](./supabase/schema.sql).
4. Catat **Project URL** dan **Anon Public Key** dari pengaturan API Supabase Anda.

---

## 2. Push Proyek ke Repository GitHub

Dari folder proyek, hubungkan ke repository GitHub Anda lalu push ke branch `main`:

```powershell
git add .
git commit -m "Setup sistem pengadaan kantor & deploy Cloudflare"
git branch -M main
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```

---

## 3. Cara Deploy Otomatis dari GitHub

Anda dapat memilih salah satu dari dua cara berikut:

### Opsi A: GitHub Actions (Sudah Disiapkan)
Workflow sudah tersedia di [`.github/workflows/deploy-cloudflare.yml`](./.github/workflows/deploy-cloudflare.yml).
Tambahkan 4 *Repository Secrets* di GitHub (**Settings → Secrets and variables → Actions → New repository secret**):
- `CLOUDFLARE_API_TOKEN` (API Token Cloudflare dengan izin *Edit Cloudflare Workers*)
- `CLOUDFLARE_ACCOUNT_ID` (Account ID Cloudflare Anda)
- `NEXT_PUBLIC_SUPABASE_URL` (URL Supabase Self-Hosted Anda)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Anon Key Supabase Self-Hosted Anda)

Setiap kali Anda `git push` ke `main`, GitHub Actions akan otomatis menjalankan `npm run lint`, `npm run cf:build` (di Linux Ubuntu), dan deploy ke Cloudflare Workers.

### Opsi B: Cloudflare Dashboard Git Integration
1. Buka **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**.
2. Pilih repository GitHub Anda.
3. Atur:
   - **Build command:** `npm run cf:build`
   - **Deploy command:** `npx wrangler deploy`
   - **Environment variables:** `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
