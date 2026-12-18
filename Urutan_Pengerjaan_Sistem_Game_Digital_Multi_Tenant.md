# Urutan Pengerjaan
# Sistem Informasi Penjualan Game Digital Berbasis Multi-Tenant

---

**Versi:** 1.0.0  
**Tanggal:** 14 September 2026  
**Referensi PRD:** PRD_Sistem_Informasi_Penjualan_Game_Digital_Multi_Tenant.md

---

## Gambaran Umum Timeline

```
BULAN  1    2    3    4    5    6    7
       ├────┤────┤────┤────┤────┤────┤
FASE 1 ████████
FASE 2           ████████
FASE 3                    ████
FASE 4                         ████
FASE 5                              ████
```

| Fase | Nama | Durasi | Output Utama |
|---|---|---|---|
| **Fase 1** | Fondasi & Infrastruktur | Bulan 1–2 | Core sistem berjalan, autentikasi, manajemen tenant |
| **Fase 2** | Fitur Inti Penjualan | Bulan 3–4 | Katalog, stok, checkout, payment, pengiriman kode |
| **Fase 3** | Panel Admin & Laporan | Bulan 5 | Dashboard lengkap, laporan, notifikasi |
| **Fase 4** | Fitur Lanjutan & Optimasi | Bulan 6 | Promosi, custom domain, performance tuning |
| **Fase 5** | UAT & Peluncuran | Bulan 7 | Produk siap produksi & live |

---

## FASE 1 — Fondasi & Infrastruktur
### Bulan 1–2

---

### 🔧 1.1 Setup Infrastruktur & DevOps
> **Prioritas:** Kritis | **Durasi:** Minggu 1–2

- [ ] **1.1.1** Buat repository Git (GitHub/GitLab) dengan struktur monorepo atau multirepo
  - Folder: `backend/`, `frontend-storefront/`, `frontend-admin/`, `docs/`
- [ ] **1.1.2** Setup environment: `development`, `staging`, `production`
- [ ] **1.1.3** Konfigurasi Docker & Docker Compose untuk local development
  - Service: app, database (PostgreSQL), cache (Redis), queue worker, mailhog (dev)
- [ ] **1.1.4** Setup CI/CD Pipeline (GitHub Actions / GitLab CI)
  - Trigger: push ke branch → lint → test → build → deploy ke staging
- [ ] **1.1.5** Provisioning server/cloud (VPS, AWS, GCP, atau DigitalOcean)
  - Setup: Web server (Nginx), SSL/TLS (Let's Encrypt), Firewall rules
- [ ] **1.1.6** Setup wildcard subdomain DNS (`*.platform.com`)
- [ ] **1.1.7** Konfigurasi object storage (MinIO self-hosted atau AWS S3)
- [ ] **1.1.8** Setup monitoring awal: Sentry untuk error tracking

---

### 🗄️ 1.2 Desain & Setup Database
> **Prioritas:** Kritis | **Durasi:** Minggu 1–2 (paralel dengan 1.1)

- [ ] **1.2.1** Finalisasi ERD (Entity Relationship Diagram) lengkap
- [ ] **1.2.2** Buat migration script untuk semua tabel inti:
  - `tenants`, `subscription_plans`, `tenant_subscriptions`
  - `users`, `roles`, `permissions`, `role_permissions`
  - `categories`, `products`, `product_variants`, `product_images`
  - `digital_codes`
  - `orders`, `order_items`
  - `vouchers`, `voucher_usages`
  - `audit_logs`, `notifications`
- [ ] **1.2.3** Buat seed data awal (subscription plans, kategori global, super admin)
- [ ] **1.2.4** Setup database indexing untuk kolom yang sering diquery (`tenant_id`, `status`, `created_at`)
- [ ] **1.2.5** Konfigurasi database connection pooling
- [ ] **1.2.6** Setup automated backup database (cron job setiap 6 jam)

---

### 🏗️ 1.3 Setup Project Backend
> **Prioritas:** Kritis | **Durasi:** Minggu 2

- [ ] **1.3.1** Inisialisasi project backend (Laravel 11 atau Node.js/Fastify)
- [ ] **1.3.2** Install dan konfigurasi dependency utama:
  - ORM (Eloquent / Prisma / TypeORM)
  - Validation library
  - JWT library
  - Queue driver (Redis)
  - Storage driver (S3/MinIO)
  - Mailer
- [ ] **1.3.3** Setup struktur folder sesuai Clean Architecture:
  - `app/Http/Controllers/`, `app/Services/`, `app/Repositories/`, `app/Models/`
- [ ] **1.3.4** Konfigurasi environment variables (`.env.example` terdokumentasi)
- [ ] **1.3.5** Setup OpenAPI/Swagger dokumentasi otomatis
- [ ] **1.3.6** Buat base response format API (success/error wrapper)

---

### 🏗️ 1.4 Setup Project Frontend
> **Prioritas:** Tinggi | **Durasi:** Minggu 2

- [ ] **1.4.1** Inisialisasi project storefront (Next.js 14)
- [ ] **1.4.2** Inisialisasi project admin panel (React + Vite atau Inertia.js)
- [ ] **1.4.3** Setup design system:
  - Palet warna, tipografi, spacing, shadow
  - Komponen dasar: Button, Input, Card, Modal, Table, Badge, Alert
- [ ] **1.4.4** Setup state management (Zustand / Redux Toolkit / Pinia)
- [ ] **1.4.5** Setup HTTP client (Axios) dengan interceptor untuk JWT refresh
- [ ] **1.4.6** Konfigurasi routing & layout utama

---

### 🔐 1.5 Modul Autentikasi & Manajemen Pengguna
> **Prioritas:** Kritis | **Durasi:** Minggu 3–4
> **Dependency:** 1.2, 1.3

- [ ] **1.5.1** Implementasi registrasi akun (email + password)
- [ ] **1.5.2** Implementasi verifikasi email (kirim link/OTP via email)
- [ ] **1.5.3** Implementasi login (email + password)
- [ ] **1.5.4** Implementasi JWT: generate access token & refresh token
- [ ] **1.5.5** Implementasi endpoint refresh token & logout
- [ ] **1.5.6** Implementasi Google OAuth 2.0 (login via Google)
- [ ] **1.5.7** Implementasi Two-Factor Authentication (TOTP/Google Authenticator)
- [ ] **1.5.8** Implementasi lupa password & reset password via email
- [ ] **1.5.9** Implementasi account lockout (5x gagal login → lock 30 menit)
- [ ] **1.5.10** Implementasi RBAC (Role-Based Access Control):
  - Definisi roles: `super_admin`, `tenant_owner`, `tenant_manager`, `tenant_cashier`, `buyer`
  - Middleware otorisasi per endpoint
- [ ] **1.5.11** Unit test untuk semua alur autentikasi
- [ ] **1.5.12** Halaman frontend: Login, Register, Forgot Password, Reset Password, Verify Email

---

### 🏢 1.6 Modul Manajemen Tenant
> **Prioritas:** Kritis | **Durasi:** Minggu 5–6
> **Dependency:** 1.5

- [ ] **1.6.1** Implementasi registrasi tenant baru:
  - Form: nama bisnis, email, subdomain, nomor telepon
  - Validasi keunikan subdomain (real-time via API)
  - Kirim email aktivasi
- [ ] **1.6.2** Implementasi Tenant Context Middleware:
  - Extract hostname dari request
  - Lookup `tenant_id` dari subdomain (dengan cache Redis)
  - Inject `tenant_id` ke semua query via Global Scope
- [ ] **1.6.3** Implementasi manajemen subscription plan:
  - CRUD paket (Super Admin)
  - Assign plan ke tenant
  - Logika trial period (14 hari)
- [ ] **1.6.4** Implementasi konfigurasi tenant (Super Admin panel):
  - Lihat daftar semua tenant
  - Suspend / Activate tenant
  - Detail dan edit data tenant
- [ ] **1.6.5** Implementasi pengaturan toko (Tenant Admin):
  - Upload logo & favicon (simpan ke S3/MinIO)
  - Konfigurasi nama toko, warna tema, zona waktu
  - Edit informasi kontak & alamat
- [ ] **1.6.6** Unit test isolasi data tenant (memastikan cross-tenant tidak bisa)
- [ ] **1.6.7** Halaman frontend: Registrasi Tenant, Onboarding Wizard, Pengaturan Toko

---

### ✅ Checklist Akhir Fase 1

- [ ] Semua service berjalan di environment staging
- [ ] CI/CD pipeline berhasil deploy otomatis
- [ ] Login, registrasi, dan RBAC berfungsi
- [ ] Tenant dapat mendaftar dan konfigurasi toko dasar
- [ ] Isolasi data antar tenant terverifikasi melalui unit test
- [ ] Dokumentasi API (Swagger) tersedia dan up-to-date

---

---

## FASE 2 — Fitur Inti Penjualan
### Bulan 3–4

---

### 📦 2.1 Modul Katalog Produk
> **Prioritas:** Kritis | **Durasi:** Minggu 7–8
> **Dependency:** Fase 1 selesai

- [ ] **2.1.1** Implementasi CRUD kategori oleh Super Admin (kategori global)
- [ ] **2.1.2** Implementasi CRUD subkategori oleh Tenant Admin
- [ ] **2.1.3** Implementasi CRUD produk:
  - Field: nama, slug, kategori, platform, deskripsi (rich text), harga jual, harga modal
  - Upload gambar thumbnail (max 3, resize otomatis, simpan ke S3)
  - Duplikasi produk
  - Arsipkan/nonaktifkan produk
- [ ] **2.1.4** Implementasi varian produk (misal: denominasi 10rb, 20rb, 50rb)
- [ ] **2.1.5** Implementasi pencarian produk dengan full-text search
- [ ] **2.1.6** Implementasi filter produk (kategori, platform, harga, ketersediaan stok)
- [ ] **2.1.7** Unit test CRUD produk & kategori

---

### 🗃️ 2.2 Modul Manajemen Stok Digital
> **Prioritas:** Kritis | **Durasi:** Minggu 8–9
> **Dependency:** 2.1

- [ ] **2.2.1** Implementasi tabel `digital_codes` dengan enkripsi AES-256 untuk kolom kode
- [ ] **2.2.2** Implementasi upload kode digital:
  - Upload file CSV/TXT (satu kode per baris)
  - Validasi format kode
  - Deteksi dan tolak kode duplikat
  - Proses secara background job (queue) untuk file besar
- [ ] **2.2.3** Implementasi status kode: `available`, `reserved`, `sold`, `invalid`
- [ ] **2.2.4** Implementasi tampilan daftar kode per produk di admin panel (dengan masking)
- [ ] **2.2.5** Implementasi konfigurasi batas stok minimum (low stock alert threshold)
- [ ] **2.2.6** Implementasi job/scheduler cek stok → kirim notifikasi jika stok di bawah threshold
- [ ] **2.2.7** Unit test: upload bulk, deteksi duplikat, enkripsi/dekripsi kode

---

### 🛒 2.3 Storefront Publik
> **Prioritas:** Kritis | **Durasi:** Minggu 9–10
> **Dependency:** 2.1, 2.2

- [ ] **2.3.1** Halaman Beranda (Home):
  - Banner hero (dapat dikonfigurasi tenant)
  - Seksi produk unggulan
  - Seksi kategori
  - Seksi flash sale (jika ada)
- [ ] **2.3.2** Halaman Katalog Produk (`/products`):
  - Grid produk dengan pagination
  - Sidebar filter (kategori, platform, rentang harga)
  - Search bar real-time dengan autocomplete
  - Tampilkan badge stok habis jika tidak tersedia
- [ ] **2.3.3** Halaman Detail Produk (`/products/:slug`):
  - Gambar produk, nama, deskripsi, harga
  - Pilih varian (jika ada)
  - Tampilkan jumlah stok tersisa (bukan jumlah pasti, tapi indikator: Tersedia / Hampir Habis / Habis)
  - Tombol "Beli Sekarang"
- [ ] **2.3.4** Halaman Keranjang Belanja (`/cart`):
  - Daftar produk yang dipilih
  - Update kuantitas, hapus item
  - Ringkasan harga
- [ ] **2.3.5** Terapkan theming dinamis berdasarkan konfigurasi tenant (warna, logo, nama toko)
- [ ] **2.3.6** Implementasi SEO: meta title, description, og:image per halaman

---

### 💳 2.4 Modul Checkout & Pembayaran
> **Prioritas:** Kritis | **Durasi:** Minggu 10–11
> **Dependency:** 2.3

- [ ] **2.4.1** Halaman Checkout (`/checkout`):
  - Form: email, nama (opsional), nomor WhatsApp (opsional)
  - Input kode voucher (validasi real-time)
  - Ringkasan pesanan & total harga
- [ ] **2.4.2** Implementasi logika reservasi stok (reserve kode selama 15 menit saat checkout)
- [ ] **2.4.3** Implementasi pembatalan reservasi otomatis (scheduled job / Redis TTL)
- [ ] **2.4.4** Halaman Pilih Metode Pembayaran (`/checkout/payment`):
  - Tampilkan metode yang diaktifkan tenant
  - Tampilkan total final
- [ ] **2.4.5** Integrasi Midtrans (payment gateway utama):
  - Buat payment request ke Midtrans API
  - Redirect / tampilkan instruksi pembayaran
  - Endpoint webhook untuk menerima notifikasi pembayaran
  - Validasi signature webhook Midtrans
  - Implementasi idempotency key (cegah proses ganda)
- [ ] **2.4.6** Implementasi logika update status pesanan berdasarkan webhook:
  - `pending` → `paid` → trigger pengiriman kode
  - `pending` → `expired` / `cancelled` → lepas reservasi stok
- [ ] **2.4.7** Unit & integration test: skenario pembayaran sukses, gagal, expired
- [ ] **2.4.8** Test webhook menggunakan Midtrans sandbox

---

### 📧 2.5 Modul Pengiriman Kode Digital
> **Prioritas:** Kritis | **Durasi:** Minggu 11–12
> **Dependency:** 2.4

- [ ] **2.5.1** Implementasi logika pemilihan kode (FIFO — kode terlama pertama diambil)
- [ ] **2.5.2** Implementasi job pengiriman kode digital (dijalankan via queue setelah pembayaran sukses)
- [ ] **2.5.3** Integrasi email service (SendGrid atau Mailgun):
  - Template email HTML: konfirmasi pesanan + kode digital
  - Template dapat dikustomisasi per tenant (logo, warna)
- [ ] **2.5.4** Halaman Konfirmasi Pesanan (`/orders/:id`):
  - Tampilkan kode digital dengan tombol "Salin"
  - Status pesanan
  - Informasi produk yang dibeli
  - Instruksi penggunaan kode
- [ ] **2.5.5** Halaman Tracking Pesanan (dapat diakses tanpa login via order ID + email)
- [ ] **2.5.6** Implementasi retry mechanism jika pengiriman email gagal (max 3x retry)
- [ ] **2.5.7** Unit test: pengiriman kode FIFO, retry, pengiriman email

---

### ✅ Checklist Akhir Fase 2

- [ ] Tenant dapat menambah produk dan upload kode digital
- [ ] Buyer dapat browse produk, checkout, dan bayar
- [ ] Kode digital terkirim via email setelah pembayaran sukses
- [ ] Reservasi stok berfungsi dan auto-release saat timeout
- [ ] Webhook Midtrans berfungsi di sandbox
- [ ] Alur pembelian end-to-end diuji manual oleh tim

---

---

## FASE 3 — Panel Admin & Laporan
### Bulan 5

---

### 🖥️ 3.1 Admin Panel Tenant
> **Prioritas:** Kritis | **Durasi:** Minggu 13–14
> **Dependency:** Fase 2 selesai

- [ ] **3.1.1** Dashboard utama tenant:
  - Ringkasan: total pesanan hari ini, total revenue, produk aktif, stok kritis
  - Grafik tren penjualan (7 hari / 30 hari)
  - Tabel pesanan terbaru
- [ ] **3.1.2** Halaman manajemen produk (list, create, edit, delete, duplicate, archive)
- [ ] **3.1.3** Halaman manajemen stok digital:
  - Lihat daftar kode per produk (dengan masking)
  - Upload bulk kode (dengan progress bar)
  - Tandai kode sebagai invalid
- [ ] **3.1.4** Halaman manajemen pesanan:
  - List pesanan dengan filter status, tanggal, produk
  - Detail pesanan (informasi buyer, produk, kode yang dikirim, riwayat status)
  - Proses refund manual (dengan catatan alasan)
  - Kirim ulang kode digital ke email buyer
- [ ] **3.1.5** Halaman manajemen pelanggan terdaftar
- [ ] **3.1.6** Halaman manajemen staff:
  - Undang staff via email
  - Assign role (manager/cashier)
  - Nonaktifkan akun staff
- [ ] **3.1.7** Halaman pengaturan pembayaran:
  - Toggle aktif/nonaktif metode pembayaran
  - Input API key payment gateway (per tenant, tersimpan terenkripsi)

---

### 🖥️ 3.2 Super Admin Panel
> **Prioritas:** Kritis | **Durasi:** Minggu 14–15
> **Dependency:** 3.1

- [ ] **3.2.1** Dashboard global Super Admin:
  - Total tenant aktif, total GMV, total transaksi, pendapatan langganan bulan ini
  - Grafik pertumbuhan tenant baru per bulan
  - Tabel tenant terbaru
- [ ] **3.2.2** Halaman manajemen tenant:
  - List semua tenant dengan status, plan, tanggal bergabung
  - Detail tenant (info bisnis, statistik, log aktivitas)
  - Suspend / Activate tenant
  - Ubah plan tenant
- [ ] **3.2.3** Halaman manajemen subscription plan (CRUD paket)
- [ ] **3.2.4** Halaman manajemen kategori global (CRUD)
- [ ] **3.2.5** Halaman laporan global (aggregat semua tenant)

---

### 📊 3.3 Modul Laporan & Analitik
> **Prioritas:** Tinggi | **Durasi:** Minggu 15–16
> **Dependency:** 3.1, 3.2

- [ ] **3.3.1** Laporan penjualan tenant:
  - Total pesanan & revenue per periode (harian/mingguan/bulanan)
  - Produk terlaris (top 10)
  - Breakdown metode pembayaran
- [ ] **3.3.2** Laporan stok:
  - Produk dengan stok kritis (di bawah threshold)
  - Produk habis stok
  - Riwayat pengisian stok
- [ ] **3.3.3** Laporan keuangan:
  - Gross revenue vs biaya modal
  - Estimasi margin keuntungan
  - Biaya payment gateway
- [ ] **3.3.4** Implementasi ekspor laporan ke CSV dan PDF
- [ ] **3.3.5** Implementasi scheduled report (kirim laporan harian/mingguan ke email tenant)

---

### 🔔 3.4 Modul Notifikasi
> **Prioritas:** Tinggi | **Durasi:** Minggu 16
> **Dependency:** 3.1

- [ ] **3.4.1** Implementasi notifikasi email untuk semua event:
  - Registrasi & verifikasi akun
  - Pesanan berhasil dibuat
  - Pembayaran dikonfirmasi + kode digital
  - Pembayaran gagal/expired
  - Stok hampir habis (ke tenant admin)
  - Tagihan langganan jatuh tempo
- [ ] **3.4.2** Implementasi notifikasi real-time di dashboard (WebSocket/SSE):
  - Pesanan baru masuk (notif langsung muncul di panel tenant)
  - Konfirmasi pembayaran
  - Alert stok kritis
- [ ] **3.4.3** Implementasi pusat notifikasi (notification center) di admin panel
- [ ] **3.4.4** Implementasi konfigurasi notifikasi per tenant (aktifkan/nonaktifkan jenis notifikasi)

---

### ✅ Checklist Akhir Fase 3

- [ ] Tenant admin dapat mengelola semua aspek toko dari dashboard
- [ ] Super Admin dapat memantau dan mengelola semua tenant
- [ ] Laporan penjualan, stok, dan keuangan tersedia dan dapat diekspor
- [ ] Notifikasi email berjalan untuk semua event penting
- [ ] Notifikasi real-time berfungsi di dashboard admin

---

---

## FASE 4 — Fitur Lanjutan & Optimasi
### Bulan 6

---

### 🎁 4.1 Modul Promosi & Marketing
> **Prioritas:** Tinggi | **Durasi:** Minggu 17–18
> **Dependency:** Fase 3 selesai

- [ ] **4.1.1** Implementasi sistem voucher:
  - CRUD voucher (tipe: persentase / nominal)
  - Konfigurasi: min. pembelian, batas penggunaan total, batas per user, periode aktif
  - Batasi ke produk/kategori tertentu (opsional)
  - Validasi voucher saat checkout (real-time)
- [ ] **4.1.2** Implementasi Flash Sale:
  - Tenant set harga diskon + periode waktu per produk
  - Countdown timer di storefront
  - Harga otomatis kembali normal setelah periode berakhir
- [ ] **4.1.3** Implementasi Program Loyalitas (Poin):
  - Konfigurasi: berapa poin per 1.000 IDR pembelian
  - Akumulasi poin untuk buyer yang memiliki akun
  - Redeem poin saat checkout
  - Riwayat poin di halaman akun buyer

---

### 💬 4.2 Notifikasi WhatsApp
> **Prioritas:** Menengah | **Durasi:** Minggu 18
> **Dependency:** 2.5

- [ ] **4.2.1** Integrasi WhatsApp Business API (Meta) atau provider lokal (Fonnte/WabizPro)
- [ ] **4.2.2** Template pesan WhatsApp: konfirmasi pesanan + kode digital
- [ ] **4.2.3** Kirim WA jika buyer memasukkan nomor WhatsApp saat checkout
- [ ] **4.2.4** Konfigurasi per tenant: aktifkan/nonaktifkan fitur WA, masukkan API key WA

---

### 🌐 4.3 Custom Domain Tenant
> **Prioritas:** Menengah | **Durasi:** Minggu 18–19
> **Dependency:** 1.6

- [ ] **4.3.1** Implementasi verifikasi custom domain:
  - Tenant input custom domain di pengaturan
  - Sistem instruksikan tenant untuk tambah CNAME record ke DNS mereka
  - Sistem verifikasi CNAME record
- [ ] **4.3.2** Implementasi routing custom domain → tenant_id di level server/middleware
- [ ] **4.3.3** Provisioning SSL otomatis untuk custom domain (Let's Encrypt via ACME challenge)

---

### 💳 4.4 Integrasi Payment Gateway Tambahan
> **Prioritas:** Tinggi | **Durasi:** Minggu 19
> **Dependency:** 2.4

- [ ] **4.4.1** Integrasi Xendit sebagai payment gateway alternatif
  - Endpoint webhook Xendit
  - Validasi signature Xendit
- [ ] **4.4.2** Implementasi logika fallback: jika gateway utama gagal, arahkan ke gateway kedua
- [ ] **4.4.3** Konfigurasi per tenant: pilih gateway mana yang digunakan

---

### ⚡ 4.5 Performance & Security Hardening
> **Prioritas:** Kritis | **Durasi:** Minggu 19–20
> **Dependency:** Semua fitur utama selesai

- [ ] **4.5.1** Audit dan optimasi query database (tambah index yang kurang, hindari N+1 query)
- [ ] **4.5.2** Implementasi caching agresif menggunakan Redis:
  - Cache katalog produk per tenant (invalidate saat ada perubahan produk)
  - Cache konfigurasi tenant (invalidate saat pengaturan diubah)
  - Cache hasil laporan yang berat
- [ ] **4.5.3** Implementasi rate limiting di semua endpoint (per IP dan per akun)
- [ ] **4.5.4** Implementasi WAF rules di level CDN (CloudFlare)
- [ ] **4.5.5** Security audit: review semua endpoint untuk SQL Injection, XSS, IDOR
- [ ] **4.5.6** Implementasi audit log untuk aksi sensitif (login, akses kode, ubah password, dll.)
- [ ] **4.5.7** Load testing menggunakan k6:
  - Skenario: 500 concurrent users, 10 menit
  - Perbaiki bottleneck yang ditemukan
- [ ] **4.5.8** Setup Prometheus + Grafana untuk monitoring performa produksi

---

### ✅ Checklist Akhir Fase 4

- [ ] Voucher, flash sale, dan program poin berfungsi
- [ ] Notifikasi WhatsApp terkirim setelah transaksi
- [ ] Custom domain dapat dikonfigurasi dan diverifikasi
- [ ] Xendit terintegrasi dan fallback berfungsi
- [ ] Load test lulus dengan P95 < 500ms dan error rate < 0.1%
- [ ] Tidak ada celah keamanan kritis (hasil security audit)

---

---

## FASE 5 — UAT & Peluncuran
### Bulan 7

---

### 🧪 5.1 User Acceptance Testing (UAT)
> **Prioritas:** Kritis | **Durasi:** Minggu 21–22

- [ ] **5.1.1** Siapkan dokumen skenario UAT:
  - Skenario untuk Super Admin
  - Skenario untuk Tenant Admin
  - Skenario untuk Buyer (guest & member)
- [ ] **5.1.2** Rekrut 5–10 tenant beta (reseller nyata)
- [ ] **5.1.3** Onboarding tenant beta ke environment staging
- [ ] **5.1.4** Lakukan sesi pengujian bersama stakeholder
- [ ] **5.1.5** Kumpulkan feedback (bug report, saran UI/UX, fitur yang kurang)
- [ ] **5.1.6** Triage dan prioritasi bug:
  - P0: Critical (blokir launch) → wajib fix
  - P1: Major → fix sebelum launch
  - P2: Minor → dapat di-fix setelah launch

---

### 🐛 5.2 Bug Fixing & Penyempurnaan
> **Prioritas:** Kritis | **Durasi:** Minggu 22–23

- [ ] **5.2.1** Perbaiki semua bug P0 dan P1 dari hasil UAT
- [ ] **5.2.2** Penyempurnaan UI/UX berdasarkan feedback tenant beta
- [ ] **5.2.3** Pastikan semua template email terlihat rapi di berbagai email client (Gmail, Outlook, Apple Mail)
- [ ] **5.2.4** Pastikan tampilan storefront responsif di berbagai ukuran layar (360px, 768px, 1280px)
- [ ] **5.2.5** Review dan update dokumentasi API (Swagger) agar akurat

---

### 📚 5.3 Dokumentasi
> **Prioritas:** Tinggi | **Durasi:** Minggu 22–23 (paralel dengan bug fixing)

- [ ] **5.3.1** Buat dokumentasi pengguna (user guide) untuk:
  - Tenant Admin: cara registrasi, tambah produk, upload stok, kelola pesanan
  - Super Admin: cara kelola tenant, paket, laporan
- [ ] **5.3.2** Buat video tutorial singkat untuk proses onboarding tenant
- [ ] **5.3.3** Buat halaman FAQ di website platform
- [ ] **5.3.4** Finalisasi dokumentasi API untuk integrasi pihak ketiga (jika ada)
- [ ] **5.3.5** Dokumentasi runbook untuk tim operasional (cara restart service, cek log, dll.)

---

### 🚀 5.4 Deployment Produksi & Go-Live
> **Prioritas:** Kritis | **Durasi:** Minggu 24

- [ ] **5.4.1** Final review checklist keamanan sebelum go-live
- [ ] **5.4.2** Setup monitoring & alerting lengkap di produksi (Sentry, Grafana)
- [ ] **5.4.3** Konfigurasi auto-scaling di server produksi
- [ ] **5.4.4** Lakukan smoke test di environment produksi setelah deploy:
  - Registrasi tenant → tambah produk → pembelian → terima kode
- [ ] **5.4.5** Switch DNS utama (go-live)
- [ ] **5.4.6** Pantau sistem secara intensif selama 48 jam pertama setelah launch
- [ ] **5.4.7** Siapkan rencana rollback jika ada issue kritis

---

### ✅ Checklist Akhir Fase 5 (Go-Live Checklist)

- [ ] Semua bug P0 dan P1 sudah diperbaiki
- [ ] Smoke test di produksi lulus
- [ ] SSL/TLS aktif dan valid
- [ ] Backup database otomatis berjalan
- [ ] Monitoring & alerting aktif
- [ ] Dokumentasi pengguna tersedia
- [ ] Tim siaga (on-call) selama 48 jam pertama pasca-launch

---

---

## Diagram Dependency Antar Modul

```
[1.1 Infrastruktur] ──────────────────────────────────────────────┐
[1.2 Database]       ──────────────────────────────────────────┐  │
                                                               │  │
[1.3 Setup Backend] ◄──────────────────────────────────────────┘  │
[1.4 Setup Frontend]◄──────────────────────────────────────────────┘
        │
        ▼
[1.5 Autentikasi & RBAC]
        │
        ▼
[1.6 Manajemen Tenant]
        │
        ▼
[2.1 Katalog Produk]
        │
        ▼
[2.2 Stok Digital] ──────────────────────────┐
        │                                    │
        ▼                                    ▼
[2.3 Storefront]                    [2.5 Pengiriman Kode]
        │                                    ▲
        ▼                                    │
[2.4 Checkout & Payment] ────────────────────┘
        │
        ▼
[3.1 Admin Panel Tenant]
[3.2 Super Admin Panel]
        │
        ▼
[3.3 Laporan & Analitik]
[3.4 Notifikasi]
        │
        ▼
[4.1 Promosi]
[4.2 WhatsApp]
[4.3 Custom Domain]
[4.4 Payment Gateway Tambahan]
[4.5 Performance & Security]
        │
        ▼
[5.1 UAT] → [5.2 Bug Fix] → [5.3 Dokumentasi] → [5.4 Go-Live]
```

---

## Ringkasan Total Task

| Fase | Jumlah Task | Durasi |
|---|---|---|
| Fase 1 — Fondasi | 34 task | Bulan 1–2 (8 minggu) |
| Fase 2 — Fitur Inti | 27 task | Bulan 3–4 (6 minggu) |
| Fase 3 — Admin & Laporan | 18 task | Bulan 5 (4 minggu) |
| Fase 4 — Fitur Lanjutan | 20 task | Bulan 6 (4 minggu) |
| Fase 5 — UAT & Launch | 21 task | Bulan 7 (4 minggu) |
| **Total** | **120 task** | **7 bulan** |

---

## Tips Prioritasi

> **Aturan "MVP First"**: Selesaikan alur inti terlebih dahulu:
> `Daftar Tenant → Tambah Produk → Upload Kode → Beli → Bayar → Terima Kode`
> Fitur lain adalah pelengkap yang dapat ditambahkan secara iteratif.

| Prioritas | Modul | Alasan |
|---|---|---|
| 🔴 **Must Have** | Auth, Tenant, Produk, Stok, Checkout, Payment, Pengiriman Kode | Core bisnis, tanpa ini sistem tidak bisa digunakan |
| 🟡 **Should Have** | Admin Panel, Laporan, Notifikasi Email | Operasional tenant bergantung pada ini |
| 🟢 **Nice to Have** | Voucher, Flash Sale, WhatsApp, Custom Domain, Poin | Meningkatkan value, dapat ditambahkan di fase berikutnya |

---

*Dokumen ini bersifat panduan dan dapat disesuaikan dengan kapasitas tim dan perubahan prioritas bisnis.*
