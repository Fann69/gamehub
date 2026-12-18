# Product Requirements Document (PRD)
# Rancang Bangun Sistem Informasi Penjualan Game Digital Berbasis Multi-Tenant

---

**Dokumen Versi:** 1.0.0  
**Tanggal Pembuatan:** 14 September 2026  
**Status:** Draft  
**Penulis:** [Nama Tim / Penulis]  
**Reviewer:** [Nama Reviewer]

---

## Daftar Isi

1. [Pendahuluan](#1-pendahuluan)
2. [Tujuan Produk](#2-tujuan-produk)
3. [Ruang Lingkup](#3-ruang-lingkup)
4. [Definisi, Akronim, dan Singkatan](#4-definisi-akronim-dan-singkatan)
5. [Pemangku Kepentingan (Stakeholder)](#5-pemangku-kepentingan-stakeholder)
6. [Kebutuhan Pengguna (User Stories)](#6-kebutuhan-pengguna-user-stories)
7. [Kebutuhan Fungsional](#7-kebutuhan-fungsional)
8. [Kebutuhan Non-Fungsional](#8-kebutuhan-non-fungsional)
9. [Arsitektur Multi-Tenant](#9-arsitektur-multi-tenant)
10. [Desain Antarmuka Pengguna (UI/UX)](#10-desain-antarmuka-pengguna-uiux)
11. [Model Data](#11-model-data)
12. [Integrasi Sistem Pihak Ketiga](#12-integrasi-sistem-pihak-ketiga)
13. [Keamanan Sistem](#13-keamanan-sistem)
14. [Rencana Pengujian](#14-rencana-pengujian)
15. [Rencana Implementasi & Milestones](#15-rencana-implementasi--milestones)
16. [Risiko dan Mitigasi](#16-risiko-dan-mitigasi)
17. [Kriteria Keberhasilan (Success Metrics)](#17-kriteria-keberhasilan-success-metrics)
18. [Lampiran](#18-lampiran)

---

## 1. Pendahuluan

### 1.1 Latar Belakang

Industri game digital mengalami pertumbuhan eksponensial dalam beberapa tahun terakhir. Berdasarkan laporan Newzoo 2024, pasar game global mencapai nilai USD 184 miliar, dengan segmen game digital (unduhan dan layanan berbasis cloud) mendominasi lebih dari 90% transaksi. Di Indonesia, penetrasi internet yang terus meningkat mendorong lonjakan konsumen game digital, menciptakan peluang besar bagi para penjual (reseller) untuk memasarkan produk seperti voucher game, top-up saldo, dan lisensi game digital.

Namun, banyak UMKM dan reseller game digital masih mengelola transaksi secara manual atau menggunakan platform yang tidak terintegrasi, mengakibatkan inefisiensi operasional, risiko kesalahan pencatatan, dan sulitnya skalabilitas bisnis. Kebutuhan akan sebuah platform terpusat yang dapat melayani **banyak penjual (multi-tenant)** secara bersamaan, dengan isolasi data yang aman dan manajemen yang terstruktur, menjadi sangat krusial.

### 1.2 Permasalahan yang Diangkat

| # | Permasalahan | Dampak |
|---|---|---|
| 1 | Pengelolaan stok produk digital yang tidak terstruktur | Kelebihan/kekurangan stok, kehilangan pendapatan |
| 2 | Proses transaksi manual rentan kesalahan | Kerugian finansial, kepercayaan pelanggan menurun |
| 3 | Tidak ada sistem pelaporan terpadu untuk reseller | Sulit memantau performa bisnis |
| 4 | Skalabilitas platform individual sangat terbatas | Biaya infrastruktur tinggi per penjual |
| 5 | Keamanan data transaksi dan identitas pelanggan | Potensi kebocoran data dan penipuan |

### 1.3 Solusi yang Diusulkan

Membangun **Sistem Informasi Penjualan Game Digital Berbasis Multi-Tenant** — sebuah platform SaaS (Software as a Service) yang memungkinkan banyak tenant (toko/reseller) beroperasi dalam satu infrastruktur terpusat namun dengan data yang terisolasi sepenuhnya. Setiap tenant mendapatkan subdomain, branding, dan pengaturan mandiri, sementara platform owner mengelola seluruh ekosistem dari satu panel administrasi.

---

## 2. Tujuan Produk

### 2.1 Tujuan Bisnis

- Menyediakan platform SaaS siap pakai bagi reseller game digital Indonesia.
- Mengurangi biaya infrastruktur melalui pendekatan shared infrastructure multi-tenant.
- Membuka aliran pendapatan baru melalui model langganan (subscription) per tenant.
- Mempercepat time-to-market bagi penjual game digital baru.

### 2.2 Tujuan Teknis

- Membangun sistem dengan isolasi data antar tenant yang aman dan terstandar.
- Menyediakan API RESTful yang dapat diintegrasikan dengan platform pembayaran dan supplier.
- Memastikan sistem mampu menangani skala ratusan tenant dan ribuan transaksi per hari.
- Mengimplementasikan manajemen lisensi/kode digital yang otomatis dan aman.

### 2.3 Tujuan Pengguna

- Memudahkan tenant dalam mengelola produk, stok, dan transaksi dari satu dashboard.
- Memberikan pengalaman belanja yang cepat, aman, dan terpercaya bagi pembeli akhir (end-user).
- Menyediakan laporan analitik real-time untuk pengambilan keputusan bisnis.

---

## 3. Ruang Lingkup

### 3.1 Dalam Ruang Lingkup (In Scope)

- ✅ Manajemen tenant (registrasi, onboarding, konfigurasi, suspensi)
- ✅ Katalog produk game digital (game keys, voucher, top-up, langganan)
- ✅ Manajemen stok kode digital otomatis
- ✅ Keranjang belanja dan proses checkout
- ✅ Integrasi payment gateway (Midtrans, DOKU, Xendit)
- ✅ Sistem pengiriman kode digital otomatis via email/WhatsApp
- ✅ Panel administrasi super-admin (platform owner)
- ✅ Panel administrasi tenant (toko individual)
- ✅ Storefront publik per tenant (subdomain/custom domain)
- ✅ Manajemen pengguna dan peran (RBAC)
- ✅ Laporan penjualan, keuangan, dan stok
- ✅ Sistem notifikasi (email, WhatsApp, push notification)
- ✅ Manajemen diskon, voucher, dan program loyalitas per tenant
- ✅ Dukungan multi-currency (IDR, USD)

### 3.2 Di Luar Ruang Lingkup (Out of Scope)

- ❌ Pengembangan aplikasi mobile native (iOS/Android) — fase berikutnya
- ❌ Streaming atau distribusi konten game langsung
- ❌ Sistem anti-cheat atau verifikasi game
- ❌ Integrasi dengan platform distribusi game (Steam, Epic Games) secara langsung di fase 1
- ❌ Layanan customer support berbasis AI di fase 1

---

## 4. Definisi, Akronim, dan Singkatan

| Istilah | Definisi |
|---|---|
| **Multi-Tenant** | Arsitektur perangkat lunak di mana satu instance aplikasi melayani banyak pelanggan (tenant) secara bersamaan dengan data yang terisolasi |
| **Tenant** | Pemilik toko/reseller yang menyewa platform untuk berjualan |
| **Super Admin** | Administrator platform yang mengelola seluruh tenant dan konfigurasi sistem |
| **End-User / Buyer** | Pembeli akhir yang berbelanja di storefront milik tenant |
| **Game Key** | Kode unik untuk mengaktifkan game digital pada platform tertentu (Steam, PlayStation, dll.) |
| **Voucher Top-Up** | Kode yang digunakan untuk mengisi saldo dalam game (Google Play, Mobile Legends, dll.) |
| **SaaS** | Software as a Service — model pengiriman perangkat lunak berbasis cloud berlangganan |
| **RBAC** | Role-Based Access Control — mekanisme kontrol akses berbasis peran pengguna |
| **SKU** | Stock Keeping Unit — kode unik untuk setiap item produk |
| **API** | Application Programming Interface |
| **JWT** | JSON Web Token — standar token autentikasi |
| **CDN** | Content Delivery Network |
| **SLA** | Service Level Agreement |

---

## 5. Pemangku Kepentingan (Stakeholder)

### 5.1 Peta Pemangku Kepentingan

```
┌─────────────────────────────────────────────────────────┐
│                    PLATFORM OWNER                        │
│              (Super Admin / Developer)                   │
└────────────────────────┬────────────────────────────────┘
                         │ Mengelola
          ┌──────────────┼──────────────┐
          │              │              │
     ┌────▼────┐    ┌────▼────┐   ┌────▼────┐
     │Tenant A │    │Tenant B │   │Tenant C │
     │(Toko 1) │    │(Toko 2) │   │(Toko N) │
     └────┬────┘    └────┬────┘   └────┬────┘
          │              │              │
     ┌────▼────┐    ┌────▼────┐   ┌────▼────┐
     │Buyer A  │    │Buyer B  │   │Buyer C  │
     │(End User│    │(End User│   │(End User│
     └─────────┘    └─────────┘   └─────────┘
```

### 5.2 Detail Pemangku Kepentingan

| Pemangku Kepentingan | Peran | Kebutuhan Utama | Prioritas |
|---|---|---|---|
| **Platform Owner** | Pemilik & pengelola platform SaaS | Manajemen tenant, pendapatan, monitoring sistem | Kritis |
| **Tenant Admin** | Pemilik/admin toko digital | Kelola produk, stok, pesanan, laporan | Kritis |
| **Tenant Staff** | Karyawan toko | Proses pesanan, layanan pelanggan | Tinggi |
| **End-User (Buyer)** | Pembeli produk game digital | Kemudahan belanja, keamanan transaksi | Kritis |
| **Supplier/Distributor** | Penyedia kode digital | Integrasi API stok otomatis | Tinggi |
| **Payment Gateway** | Penyedia layanan pembayaran | Integrasi API pembayaran | Tinggi |
| **Tim Pengembang** | Pengembang sistem | Dokumentasi teknis yang jelas | Menengah |

---

## 6. Kebutuhan Pengguna (User Stories)

### 6.1 Super Admin (Platform Owner)

| ID | User Story | Prioritas | Kriteria Penerimaan |
|---|---|---|---|
| SA-001 | Sebagai Super Admin, saya ingin mendaftarkan tenant baru agar mereka dapat mulai berjualan di platform | P1 | Form pendaftaran tenant berhasil menyimpan data; tenant menerima email aktivasi dalam < 5 menit |
| SA-002 | Sebagai Super Admin, saya ingin memantau semua transaksi dari semua tenant secara real-time | P1 | Dashboard menampilkan total transaksi, revenue, dan grafik aktifitas dengan delay < 30 detik |
| SA-003 | Sebagai Super Admin, saya ingin menangguhkan (suspend) tenant yang melanggar kebijakan | P1 | Akun tenant tersuspensi dalam < 1 menit; storefront tenant menampilkan halaman maintenance |
| SA-004 | Sebagai Super Admin, saya ingin menetapkan paket langganan (subscription plan) dengan fitur yang berbeda | P2 | Paket dapat dikonfigurasi dengan batas produk, transaksi, dan fitur; auto-downgrade saat expired |
| SA-005 | Sebagai Super Admin, saya ingin melihat laporan pendapatan platform secara global | P1 | Laporan dapat difilter per periode, tenant, dan kategori produk; ekspor ke CSV/PDF |
| SA-006 | Sebagai Super Admin, saya ingin mengelola kategori produk global yang digunakan semua tenant | P2 | Kategori dapat ditambah, edit, nonaktifkan; perubahan langsung berlaku di semua tenant |

### 6.2 Tenant Admin

| ID | User Story | Prioritas | Kriteria Penerimaan |
|---|---|---|---|
| TA-001 | Sebagai Tenant Admin, saya ingin mengelola katalog produk game digital di toko saya | P1 | CRUD produk dengan field: nama, kategori, platform, deskripsi, harga, gambar thumbnail |
| TA-002 | Sebagai Tenant Admin, saya ingin mengunggah daftar kode digital secara bulk | P1 | Upload file CSV/TXT berisi kode; validasi duplikat; stok terupdate dalam < 30 detik |
| TA-003 | Sebagai Tenant Admin, saya ingin mendapatkan notifikasi saat stok produk hampir habis | P1 | Notifikasi email + dashboard alert saat stok ≤ batas yang dikonfigurasi |
| TA-004 | Sebagai Tenant Admin, saya ingin mengkustomisasi tampilan toko saya (logo, warna, banner) | P2 | Perubahan tampilan langsung terlihat di storefront dalam < 5 detik; preview sebelum publish |
| TA-005 | Sebagai Tenant Admin, saya ingin membuat kode voucher diskon untuk promosi | P2 | Voucher dengan tipe: persentase/nominal, batas penggunaan, tanggal expired |
| TA-006 | Sebagai Tenant Admin, saya ingin melihat laporan penjualan harian/mingguan/bulanan | P1 | Laporan menampilkan: total pesanan, revenue, produk terlaris, grafik tren |
| TA-007 | Sebagai Tenant Admin, saya ingin mengelola akun staff dengan hak akses terbatas | P2 | Buat akun staff dengan role: kasir, manajer stok; pembatasan akses per modul |
| TA-008 | Sebagai Tenant Admin, saya ingin mengatur metode pembayaran yang diterima toko saya | P1 | Toggle aktif/nonaktif payment method; konfigurasi rekening bank untuk settlement |

### 6.3 Buyer (End-User)

| ID | User Story | Prioritas | Kriteria Penerimaan |
|---|---|---|---|
| BU-001 | Sebagai Buyer, saya ingin mencari produk game yang saya butuhkan dengan cepat | P1 | Search real-time dengan autocomplete; hasil muncul dalam < 1 detik |
| BU-002 | Sebagai Buyer, saya ingin membeli produk dan menerima kode digital secara instan | P1 | Kode digital terkirim via email dalam < 2 menit setelah pembayaran dikonfirmasi |
| BU-003 | Sebagai Buyer, saya ingin melacak status pesanan saya | P1 | Halaman tracking pesanan dengan status: menunggu pembayaran, diproses, selesai, gagal |
| BU-004 | Sebagai Buyer, saya ingin membayar menggunakan berbagai metode pembayaran | P1 | Tersedia: transfer bank, e-wallet (GoPay, OVO, DANA), QRIS, kartu kredit |
| BU-005 | Sebagai Buyer, saya ingin membuat akun dan melihat riwayat pembelian | P2 | Riwayat pesanan dengan filter status; tampilkan kode digital dari pesanan sebelumnya |
| BU-006 | Sebagai Buyer, saya ingin berbelanja tanpa perlu membuat akun (guest checkout) | P1 | Checkout tanpa registrasi menggunakan email saja; kode dikirim ke email yang dimasukkan |
| BU-007 | Sebagai Buyer, saya ingin menggunakan kode voucher diskon saat checkout | P2 | Input kode voucher di halaman checkout; diskon terhitung otomatis sebelum pembayaran |

---

## 7. Kebutuhan Fungsional

### 7.1 Modul Manajemen Tenant

#### 7.1.1 Registrasi & Onboarding Tenant

**FR-TEN-001: Registrasi Tenant**
- Sistem harus menyediakan formulir pendaftaran tenant dengan field: nama bisnis, email, nomor telepon, alamat, jenis usaha, subdomain yang diinginkan.
- Sistem harus memvalidasi keunikan subdomain secara real-time sebelum form disubmit.
- Sistem harus mengirimkan email verifikasi dalam 5 menit setelah pendaftaran.
- Sistem harus menyediakan periode trial gratis yang dapat dikonfigurasi (default: 14 hari).

**FR-TEN-002: Konfigurasi Tenant**
- Setiap tenant harus dapat mengkonfigurasi: nama toko, logo, favicon, skema warna (primary, secondary, accent), banner halaman utama.
- Sistem harus mendukung custom domain selain subdomain (e.g., `toko-saya.com` menuju platform).
- Sistem harus menyediakan pengaturan bahasa (Bahasa Indonesia, English) per tenant.
- Sistem harus menyediakan konfigurasi zona waktu dan format mata uang per tenant.

**FR-TEN-003: Manajemen Paket Langganan**
- Platform harus mendukung minimal 3 tier paket: Starter, Professional, Enterprise.
- Setiap paket mendefinisikan: max produk aktif, max transaksi/bulan, fitur yang diakses, batas penyimpanan file.
- Sistem harus otomatis mendowngrade tenant ke paket lebih rendah jika pembayaran langganan gagal setelah grace period 7 hari.

| Fitur | Starter | Professional | Enterprise |
|---|---|---|---|
| Produk aktif | 50 | 500 | Unlimited |
| Transaksi/bulan | 200 | 2.000 | Unlimited |
| Staff accounts | 2 | 10 | Unlimited |
| Custom domain | Tidak | Ya | Ya |
| Analytics lanjutan | Tidak | Ya | Ya |
| API access | Tidak | Ya | Ya |
| Priority support | Tidak | Tidak | Ya |

#### 7.1.2 Isolasi Data Tenant

**FR-TEN-004: Isolasi Data**
- Data setiap tenant (produk, pesanan, pelanggan, kode digital) harus terisolasi sepenuhnya.
- Tidak ada tenant yang dapat mengakses data tenant lain dalam kondisi apapun.
- Isolasi diimplementasikan melalui mekanisme `tenant_id` pada setiap tabel database (shared schema approach) atau schema terpisah (schema-per-tenant approach).

---

### 7.2 Modul Katalog Produk

**FR-PRD-001: Manajemen Produk**
- Tenant dapat membuat, mengedit, menduplikasi, mengarsipkan, dan menghapus produk.
- Setiap produk memiliki atribut: nama, slug URL, kategori (1 atau lebih), platform (Steam, PlayStation, Xbox, Mobile, dll.), deskripsi, harga jual, harga modal (internal), gambar thumbnail (max 3 gambar), tag.
- Produk mendukung variasi (variant) misalnya: denominasi berbeda (10.000 IDR, 20.000 IDR, 50.000 IDR).
- Sistem harus mendukung penetapan harga khusus per pelanggan terdaftar (tier pricing).

**FR-PRD-002: Manajemen Kategori**
- Super Admin mengelola kategori global (e.g., PC Games, Mobile Games, Console Games, Voucher, Subscription).
- Tenant dapat membuat subkategori tambahan spesifik toko mereka.

**FR-PRD-003: Manajemen Stok Digital**
- Setiap produk memiliki inventory berupa daftar kode digital (game key, serial number, voucher code).
- Kode digital tersimpan dalam format terenkripsi di database.
- Sistem mendukung upload bulk kode via file CSV/TXT (format: satu kode per baris).
- Sistem menandai kode sebagai: Available, Reserved (dalam proses checkout), Sold, Invalid.
- Sistem otomatis mengirim alert saat stok mencapai batas minimum yang dikonfigurasi tenant.
- Sistem mendukung integrasi API dengan supplier untuk pengisian stok otomatis (auto-restock).

---

### 7.3 Modul Penjualan & Transaksi

**FR-TRX-001: Proses Pemesanan**
- Buyer dapat menambahkan produk ke keranjang belanja dan melanjutkan ke checkout.
- Sistem mendukung guest checkout (tanpa akun) menggunakan email.
- Sistem harus memblokir stok (reserve) selama proses checkout dengan timeout 15 menit.
- Jika pembayaran tidak selesai dalam 15 menit, stok otomatis dilepaskan kembali.

**FR-TRX-002: Integrasi Pembayaran**
- Sistem terintegrasi dengan minimal 2 payment gateway: Midtrans dan Xendit.
- Metode pembayaran yang didukung:
  - Transfer bank (BCA, BNI, BRI, Mandiri)
  - E-Wallet (GoPay, OVO, DANA, ShopeePay)
  - QRIS
  - Virtual Account
  - Kartu Kredit/Debit (Visa, Mastercard)
- Sistem harus menerima dan memvalidasi webhook notifikasi pembayaran dari payment gateway.
- Sistem harus menangani idempotency untuk mencegah pemrosesan pembayaran ganda.

**FR-TRX-003: Pengiriman Kode Digital**
- Setelah pembayaran dikonfirmasi, sistem otomatis memilih kode digital yang tersedia (FIFO).
- Kode digital dikirimkan kepada buyer melalui:
  - Email (wajib) dalam format HTML yang rapi dengan instruksi penggunaan.
  - WhatsApp (opsional, jika nomor disediakan) menggunakan WhatsApp Business API.
  - Tampil di halaman konfirmasi pesanan dan halaman detail pesanan.
- Kode digital di halaman pesanan ditampilkan dalam format yang dapat disalin dengan satu klik.

**FR-TRX-004: Manajemen Pesanan**
- Dashboard pesanan menampilkan daftar pesanan dengan status: Pending Payment, Processing, Completed, Failed, Refunded.
- Tenant admin dapat memfilter pesanan berdasarkan: status, tanggal, produk, metode pembayaran.
- Sistem mendukung proses refund manual dengan catatan alasan refund.
- Setiap pesanan memiliki ID unik yang dapat digunakan buyer untuk melacak status.

---

### 7.4 Modul Laporan & Analitik

**FR-RPT-001: Dashboard Analitik Tenant**
- Dashboard menampilkan metrics utama: total penjualan (hari/minggu/bulan), jumlah pesanan, produk terlaris, metode pembayaran terpopuler.
- Grafik tren penjualan (line chart) dengan rentang waktu yang dapat dipilih.
- Laporan stok: produk dengan stok kritis, produk habis stok, total nilai stok.
- Laporan keuangan: gross revenue, biaya pokok, margin keuntungan, biaya payment gateway.

**FR-RPT-002: Dashboard Super Admin**
- Metrics global: total tenant aktif, total transaksi platform, total GMV (Gross Merchandise Value), pendapatan langganan.
- Grafik pertumbuhan tenant baru per bulan.
- Monitoring sistem: uptime, response time API, error rate.
- Laporan per tenant yang dapat di-drill-down.

**FR-RPT-003: Ekspor Laporan**
- Semua laporan dapat diekspor dalam format: CSV, XLSX, PDF.
- Jadwal ekspor otomatis (daily/weekly/monthly report) dikirim ke email.

---

### 7.5 Modul Promosi & Marketing

**FR-MKT-001: Sistem Voucher**
- Tenant dapat membuat kode voucher dengan konfigurasi:
  - Tipe: persentase (%) atau nominal (IDR).
  - Minimal pembelian.
  - Batas penggunaan total dan per pengguna.
  - Periode aktif (tanggal mulai dan berakhir).
  - Produk/kategori yang berlaku.

**FR-MKT-002: Program Flash Sale**
- Tenant dapat mengatur harga diskon untuk produk tertentu dalam rentang waktu terbatas.
- Sistem menampilkan countdown timer pada produk flash sale di storefront.

**FR-MKT-003: Program Loyalitas (Poin)**
- Tenant dapat mengaktifkan sistem poin untuk pembeli yang memiliki akun.
- Konfigurasi: rasio poin per IDR pembelian, nilai poin saat redeem.

---

### 7.6 Modul Notifikasi

**FR-NOT-001: Notifikasi Sistem**
- Sistem mengirimkan notifikasi email untuk event: pendaftaran akun, verifikasi email, pesanan berhasil, kode digital diterima, pembayaran gagal, stok menipis (ke tenant admin), tagihan langganan jatuh tempo.
- Template email dapat dikustomisasi per tenant (logo, warna, teks).

**FR-NOT-002: Notifikasi Real-time**
- Dashboard tenant menampilkan notifikasi real-time menggunakan WebSocket/Server-Sent Events untuk: pesanan baru masuk, konfirmasi pembayaran, stok hampir habis.

---

### 7.7 Modul Autentikasi & Manajemen Pengguna

**FR-AUTH-001: Autentikasi**
- Sistem mendukung login via: email + password, Google OAuth 2.0.
- Implementasi JWT (Access Token: 15 menit, Refresh Token: 7 hari).
- Wajib verifikasi email sebelum akun aktif.
- Dukungan Two-Factor Authentication (2FA) menggunakan TOTP (Google Authenticator).

**FR-AUTH-002: Manajemen Peran (RBAC)**

| Peran | Akses |
|---|---|
| **Super Admin** | Akses penuh ke semua modul platform |
| **Tenant Owner** | Akses penuh ke semua modul toko sendiri |
| **Tenant Manager** | Kelola produk, stok, pesanan; lihat laporan; tidak bisa ubah pengaturan billing |
| **Tenant Cashier** | Proses pesanan manual; lihat pesanan; tidak bisa kelola produk/stok |
| **Buyer** | Berbelanja, lihat riwayat pesanan sendiri |

---

## 8. Kebutuhan Non-Fungsional

### 8.1 Performa

| Metrik | Target |
|---|---|
| Waktu muat halaman storefront (First Contentful Paint) | < 2 detik |
| Response time API (P95) | < 500ms |
| Throughput | Minimal 1.000 request/detik |
| Waktu pengiriman kode digital setelah pembayaran | < 2 menit |
| Waktu pemrosesan upload bulk kode (10.000 kode) | < 60 detik |

### 8.2 Ketersediaan & Reliabilitas

| Metrik | Target |
|---|---|
| Uptime SLA | 99.9% (max downtime 8.7 jam/tahun) |
| Recovery Time Objective (RTO) | < 1 jam |
| Recovery Point Objective (RPO) | < 15 menit |
| Backup database | Setiap 6 jam, retensi 30 hari |

### 8.3 Skalabilitas

- Sistem harus mendukung hingga **1.000 tenant aktif** tanpa degradasi performa.
- Sistem harus dapat diskala secara horizontal (horizontal scaling) menggunakan container orchestration (Kubernetes).
- Komponen stateless yang memungkinkan load balancing.
- Database mendukung read replicas untuk query berat.

### 8.4 Keamanan

- Seluruh komunikasi menggunakan HTTPS/TLS 1.3.
- Kode digital disimpan dalam database dalam keadaan terenkripsi (AES-256).
- Implementasi rate limiting per IP dan per akun untuk mencegah brute-force.
- Input validation dan sanitasi untuk mencegah SQL Injection dan XSS.
- Audit log untuk semua aksi sensitif (login, ubah password, akses kode digital).
- Kepatuhan terhadap OWASP Top 10.
- Isolasi data tenant yang ketat di level database.

### 8.5 Kompatibilitas

- Storefront responsif dan mendukung browser: Chrome >= 90, Firefox >= 88, Safari >= 14, Edge >= 90.
- Tampilan mobile-first, dioptimalkan untuk layar 360px - 1920px.
- Progressive Web App (PWA) untuk pengalaman mobile yang lebih baik.

### 8.6 Kemudahan Pemeliharaan

- Kode mengikuti prinsip SOLID dan Clean Architecture.
- Code coverage unit test minimal 80%.
- Dokumentasi API menggunakan OpenAPI 3.0 (Swagger).
- Logging terpusat dengan format JSON (ELK Stack atau setara).
- Monitoring dan alerting menggunakan Prometheus + Grafana atau setara.

---

## 9. Arsitektur Multi-Tenant

### 9.1 Pendekatan Multi-Tenant yang Digunakan

Sistem menggunakan **Shared Database, Shared Schema** dengan discriminator kolom `tenant_id` pada setiap tabel yang relevan. Pendekatan ini dipilih untuk keseimbangan antara efisiensi biaya infrastruktur dan kemudahan pengelolaan.

```
┌─────────────────────────────────────────────────────────────────┐
│                        INTERNET                                  │
└─────────────────────┬──────────────────────────────────────────-┘
                      │
┌─────────────────────▼───────────────────────────────────────────┐
│                    CDN / WAF Layer                               │
│              (CloudFlare / AWS CloudFront)                       │
└─────────────────────┬───────────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────────────────┐
│                   API Gateway / Load Balancer                    │
│         Routing berdasarkan subdomain → tenant_id               │
└──────────┬──────────────────────────┬───────────────────────────┘
           │                          │
┌──────────▼──────────┐   ┌───────────▼───────────┐
│   Backend Service   │   │   Backend Service     │
│   (Instance 1)      │   │   (Instance 2)        │
│   Node.js / Laravel │   │   Node.js / Laravel   │
└──────────┬──────────┘   └───────────┬───────────┘
           │                          │
┌──────────▼──────────────────────────▼───────────────────────────┐
│                       Message Queue                              │
│                    (Redis / RabbitMQ)                            │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                    Worker Services                               │
│    Email Worker │ Payment Worker │ Code Delivery Worker         │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│                     Database Layer                               │
│   ┌──────────────────┐      ┌────────────────────────────────┐  │
│   │  Primary DB (RW) │ ───► │  Read Replica DB (RO)          │  │
│   │  (PostgreSQL)    │      │  (PostgreSQL)                  │  │
│   └──────────────────┘      └────────────────────────────────┘  │
│   ┌──────────────────┐      ┌────────────────────────────────┐  │
│   │  Cache (Redis)   │      │  File Storage (MinIO/S3)       │  │
│   └──────────────────┘      └────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 9.2 Mekanisme Identifikasi Tenant

Tenant diidentifikasi melalui **subdomain routing**:
- `toko-a.platform.com` → `tenant_id = UUID-toko-a`
- `toko-b.platform.com` → `tenant_id = UUID-toko-b`
- Custom domain: `www.toko-saya.com` → di-resolve ke platform via CNAME → `tenant_id = UUID-toko-saya`

Setiap request ke backend membawa `tenant_id` yang di-inject oleh middleware berdasarkan hostname. Seluruh query database secara otomatis difilter berdasarkan `tenant_id` aktif melalui global query scope.

### 9.3 Tenant Context Middleware

```
Request Masuk → Extract Hostname → Lookup Tenant (cache Redis)
  → Set Tenant Context → Inject tenant_id ke semua query
  → Response
```

---

## 10. Desain Antarmuka Pengguna (UI/UX)

### 10.1 Prinsip Desain

- **Clarity First**: Informasi penting (harga, stok, status pesanan) harus terlihat tanpa perlu scroll.
- **Conversion-Optimized**: Alur pembelian sesingkat mungkin (maksimal 3 langkah dari produk ke pembayaran).
- **Trust Signals**: Tampilkan indikator keamanan, testimoni, dan jumlah penjualan.
- **Mobile-First**: Desain dimulai dari layar 375px, baru diadaptasi ke desktop.

### 10.2 Peta Halaman Storefront (Tenant)

```
Storefront Publik
├── / (Beranda) — Banner, produk unggulan, kategori, flash sale
├── /products — Katalog produk dengan filter & pencarian
├── /products/:slug — Detail produk
├── /cart — Keranjang belanja
├── /checkout — Proses checkout
├── /checkout/payment — Pilih & proses pembayaran
├── /orders/:id — Tracking status pesanan
├── /account — Profil & riwayat pesanan (pengguna terdaftar)
└── /account/orders — Riwayat pesanan
```

### 10.3 Peta Halaman Admin Panel (Tenant)

```
Admin Panel Tenant
├── /admin/dashboard — Ringkasan performa toko
├── /admin/products — Daftar produk
│   ├── /admin/products/create — Tambah produk baru
│   └── /admin/products/:id/edit — Edit produk
├── /admin/inventory — Manajemen stok kode digital
├── /admin/orders — Daftar pesanan
│   └── /admin/orders/:id — Detail pesanan
├── /admin/promotions — Voucher & flash sale
├── /admin/reports — Laporan penjualan & keuangan
├── /admin/customers — Daftar pelanggan terdaftar
├── /admin/staff — Manajemen akun staff
└── /admin/settings — Pengaturan toko
    ├── /admin/settings/general — Info toko & branding
    ├── /admin/settings/payment — Metode pembayaran
    ├── /admin/settings/notifications — Konfigurasi notifikasi
    └── /admin/settings/subscription — Paket & billing
```

### 10.4 Alur Pembelian (Purchase Flow)

```
[Halaman Produk]
      │
      ▼ (Klik "Beli Sekarang")
[Halaman Checkout]
  - Input: email, nama (opsional), nomor WA (opsional)
  - Pilih varian produk (jika ada)
  - Terapkan kode voucher
      │
      ▼ (Klik "Lanjut ke Pembayaran")
[Pilih Metode Pembayaran]
  - Tampilkan semua metode yang aktif
  - Tampilkan total yang harus dibayar
      │
      ▼ (Klik "Bayar Sekarang")
[Instruksi Pembayaran / Redirect Payment Gateway]
      │
      ▼ (Pembayaran berhasil — webhook diterima)
[Halaman Konfirmasi Pesanan]
  - Tampilkan kode digital
  - Konfirmasi email terkirim
  - Link ke halaman tracking pesanan
```

---

## 11. Model Data

### 11.1 Entitas Utama

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│     tenants      │     │     products      │     │    categories    │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│ id (UUID) PK     │◄──┐ │ id (UUID) PK     │     │ id (UUID) PK     │
│ name             │   │ │ tenant_id FK      │     │ tenant_id FK     │
│ subdomain        │   └─│ category_id FK   │─────►│ parent_id FK     │
│ custom_domain    │     │ name             │     │ name             │
│ logo_url         │     │ slug             │     │ slug             │
│ settings (JSON)  │     │ description      │     │ icon_url         │
│ plan_id FK       │     │ platform         │     │ is_global        │
│ status           │     │ price            │     └──────────────────┘
│ trial_ends_at    │     │ cost_price       │
│ created_at       │     │ thumbnail_url    │     ┌──────────────────┐
└──────────────────┘     │ stock_alert_min  │     │  digital_codes   │
                         │ status           │     ├──────────────────┤
┌──────────────────┐     │ created_at       │◄────│ id (UUID) PK     │
│     orders       │     └──────────────────┘     │ product_id FK    │
├──────────────────┤                              │ tenant_id FK     │
│ id (UUID) PK     │     ┌──────────────────┐     │ code (encrypted) │
│ order_number     │     │  order_items     │     │ status           │
│ tenant_id FK     │◄────│ order_id FK      │     │ sold_at          │
│ buyer_email      │     │ product_id FK    │     │ order_item_id FK │
│ buyer_name       │     │ quantity         │     │ created_at       │
│ total_amount     │     │ unit_price       │     └──────────────────┘
│ discount_amount  │     └──────────────────┘
│ payment_method   │
│ payment_status   │     ┌──────────────────┐
│ gateway_trx_id   │     │     vouchers     │
│ status           │     ├──────────────────┤
│ notes            │     │ id (UUID) PK     │
│ created_at       │     │ tenant_id FK     │
└──────────────────┘     │ code             │
                         │ discount_type    │
┌──────────────────┐     │ discount_value   │
│      users       │     │ min_purchase     │
├──────────────────┤     │ usage_limit      │
│ id (UUID) PK     │     │ used_count       │
│ tenant_id FK     │     │ valid_from       │
│ email            │     │ valid_until      │
│ name             │     │ applicable_to    │
│ role             │     └──────────────────┘
│ password_hash    │
│ is_verified      │
│ 2fa_secret       │
│ created_at       │
└──────────────────┘
```

### 11.2 Tabel Subscription Plans

```sql
CREATE TABLE subscription_plans (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                     VARCHAR(100) NOT NULL,
    price_monthly            DECIMAL(12,2) NOT NULL,
    price_yearly             DECIMAL(12,2) NOT NULL,
    max_products             INT DEFAULT -1,
    max_transactions_monthly INT DEFAULT -1,
    max_staff                INT DEFAULT 2,
    features                 JSONB NOT NULL DEFAULT '{}',
    is_active                BOOLEAN DEFAULT TRUE,
    created_at               TIMESTAMP DEFAULT NOW()
);
```

---

## 12. Integrasi Sistem Pihak Ketiga

### 12.1 Payment Gateway

| Gateway | Tujuan | Metode |
|---|---|---|
| **Midtrans** | Payment utama (e-wallet, VA, QRIS, CC) | REST API + Webhook |
| **Xendit** | Payment alternatif, disbursement | REST API + Webhook |

**Alur Pembayaran:**
1. Backend membuat payment request ke gateway.
2. Gateway mengembalikan payment URL / instruksi pembayaran.
3. Buyer menyelesaikan pembayaran.
4. Gateway mengirim webhook ke backend.
5. Backend memvalidasi signature webhook.
6. Backend memperbarui status pesanan dan memulai pengiriman kode.

### 12.2 Email Service

| Provider | Tujuan |
|---|---|
| **SendGrid / Mailgun** | Transactional email (konfirmasi, kode digital) |
| **Template Engine** | Handlebars / MJML untuk template HTML |

### 12.3 WhatsApp Notification

| Provider | Tujuan |
|---|---|
| **WhatsApp Business API** (Meta) atau **Fonnte/WabizPro** | Pengiriman kode digital dan notifikasi via WA |

### 12.4 Penyimpanan File

| Layanan | Tujuan |
|---|---|
| **AWS S3 / MinIO** | Penyimpanan gambar produk, logo tenant, laporan ekspor |
| **CloudFlare CDN** | Distribusi aset statis untuk performa optimal |

### 12.5 Monitoring & Observability

| Tools | Tujuan |
|---|---|
| **Sentry** | Error tracking dan alerting |
| **Prometheus + Grafana** | Metrics dan visualisasi performa |
| **ELK Stack / Loki** | Log aggregation dan search |

---

## 13. Keamanan Sistem

### 13.1 Keamanan Data

- **Enkripsi data sensitif**: Kode digital dienkripsi menggunakan AES-256-GCM sebelum disimpan.
- **Enkripsi in-transit**: Seluruh komunikasi menggunakan TLS 1.3.
- **Enkripsi at-rest**: Database storage terenkripsi di level disk.
- **Masking data**: Kode digital ditampilkan dengan masking di log dan API response tertentu.

### 13.2 Keamanan Autentikasi

- Password di-hash menggunakan **bcrypt** (cost factor 12) atau **Argon2id**.
- JWT dengan masa berlaku pendek (access token 15 menit).
- Refresh token disimpan dengan rotasi (rotation) untuk deteksi theft.
- Implementasi lockout akun setelah 5 kali gagal login (unlock via email atau 30 menit).
- 2FA wajib untuk Super Admin, opsional untuk Tenant Admin.

### 13.3 Keamanan Infrastruktur

- Web Application Firewall (WAF) aktif di level CDN.
- DDoS protection melalui CloudFlare atau setara.
- Rate limiting: 100 request/menit per IP untuk endpoint publik, 300 request/menit untuk yang terautentikasi.
- Regular security vulnerability scanning (OWASP ZAP, Snyk).
- Penetration testing minimal 1x per tahun.

### 13.4 Audit & Compliance

- Audit log mencatat: siapa, apa, kapan, dari mana, untuk semua aksi sensitif.
- Log disimpan selama minimal 1 tahun.
- Kepatuhan PDPA (Personal Data Protection Act) Indonesia untuk perlindungan data pribadi.

---

## 14. Rencana Pengujian

### 14.1 Unit Testing

- **Target Coverage**: lebih dari atau sama dengan 80% untuk logika bisnis inti (transaksi, stok, pengiriman kode).
- **Tools**: Jest (Node.js) / PHPUnit (Laravel).
- Fokus area: kalkulasi harga/diskon, validasi stok, logika distribusi kode digital.

### 14.2 Integration Testing

- Pengujian integrasi API internal antar service.
- Pengujian webhook payment gateway menggunakan sandbox environment.
- Pengujian isolasi data tenant (memastikan cross-tenant access tidak bisa terjadi).

### 14.3 End-to-End Testing

- **Tools**: Playwright / Cypress.
- Skenario utama yang wajib diuji:
  1. Alur registrasi tenant hingga toko aktif.
  2. Alur pembelian produk oleh buyer (guest dan member).
  3. Konfirmasi pembayaran dan penerimaan kode digital.
  4. Upload bulk kode digital.
  5. Login multi-peran dan verifikasi pembatasan akses.

### 14.4 Performance Testing

- **Tools**: k6 / Apache JMeter.
- Skenario load test: 500 concurrent user, durasi 10 menit.
- Target: P95 response time < 500ms, error rate < 0.1%.
- Stress test: tingkatkan beban hingga sistem degraded untuk mengetahui breaking point.

### 14.5 Security Testing

- Automated SAST scanning di CI/CD pipeline (Snyk, SonarQube).
- Manual penetration testing untuk endpoint pembayaran dan pengiriman kode digital.
- Pengujian isolasi data antar tenant secara eksplisit.

---

## 15. Rencana Implementasi & Milestones

### 15.1 Fase Pengembangan

```
FASE 1: Fondasi (Bulan 1-2)
├── Setup infrastruktur & CI/CD pipeline
├── Implementasi multi-tenant core (middleware, DB setup)
├── Modul autentikasi & manajemen pengguna (RBAC)
├── Modul manajemen tenant (registrasi, onboarding, konfigurasi)
└── Database schema & migrasi

FASE 2: Fitur Inti Penjualan (Bulan 3-4)
├── Modul katalog produk & manajemen stok digital
├── Storefront publik (halaman beranda, katalog, detail produk)
├── Alur pembelian & keranjang belanja
├── Integrasi payment gateway (Midtrans)
└── Sistem pengiriman kode digital via email

FASE 3: Panel Admin & Laporan (Bulan 5)
├── Admin panel tenant (dashboard, produk, pesanan, stok)
├── Super Admin panel
├── Modul laporan & analitik dasar
└── Sistem notifikasi (email, real-time dashboard)

FASE 4: Fitur Lanjutan & Optimasi (Bulan 6)
├── Modul promosi (voucher, flash sale)
├── Integrasi payment gateway tambahan (Xendit)
├── Notifikasi WhatsApp
├── Custom domain untuk tenant
├── Performance optimization & security hardening
└── End-to-end & load testing

FASE 5: UAT & Launch (Bulan 7)
├── User Acceptance Testing bersama stakeholder
├── Onboarding tenant pilot (5-10 tenant beta)
├── Bug fixing & penyempurnaan
├── Dokumentasi pengguna & API
└── Production launch
```

### 15.2 Milestone & Target Tanggal

| Milestone | Deliverable | Target |
|---|---|---|
| M1 | Infrastruktur & core multi-tenant siap | Bulan 2 |
| M2 | MVP penjualan berjalan (beli produk → terima kode) | Bulan 4 |
| M3 | Admin panel & laporan lengkap | Bulan 5 |
| M4 | Semua fitur fase 4 selesai & diuji | Bulan 6 |
| M5 | Production launch | Bulan 7 |

### 15.3 Tech Stack Rekomendasi

| Komponen | Teknologi |
|---|---|
| **Backend** | Laravel 11 (PHP) atau Node.js (Express/Fastify) |
| **Frontend Storefront** | Next.js 14 (React) atau Nuxt.js 3 (Vue) |
| **Frontend Admin** | React + Vite atau Inertia.js |
| **Database** | PostgreSQL 16 |
| **Cache** | Redis 7 |
| **Message Queue** | Redis Queue (Horizon) atau RabbitMQ |
| **File Storage** | AWS S3 atau MinIO (self-hosted) |
| **Containerization** | Docker + Kubernetes (K8s) |
| **CI/CD** | GitHub Actions atau GitLab CI |
| **Monitoring** | Sentry + Grafana |

---

## 16. Risiko dan Mitigasi

| # | Risiko | Probabilitas | Dampak | Strategi Mitigasi |
|---|---|---|---|---|
| R1 | Kegagalan payment gateway saat transaksi puncak | Sedang | Tinggi | Fallback ke gateway kedua; antrian pembayaran; notifikasi manual |
| R2 | Kebocoran kode digital sebelum dibayar | Rendah | Sangat Tinggi | Enkripsi at-rest, RBAC ketat, audit log, kode hanya ditampilkan post-payment |
| R3 | Cross-tenant data breach (satu tenant akses data lain) | Rendah | Sangat Tinggi | Global query scope, unit test isolasi, regular penetration test |
| R4 | Performa degradasi saat tenant tumbuh pesat | Sedang | Tinggi | Horizontal scaling, read replica, indexing optimal, caching agresif |
| R5 | Serangan DDoS pada storefront populer | Sedang | Tinggi | WAF + CDN rate limiting, auto-scaling, IP blacklisting |
| R6 | Penipuan pembayaran (fraudulent transactions) | Sedang | Tinggi | Validasi webhook signature, idempotency key, fraud detection dari payment gateway |
| R7 | Ketergantungan berlebihan pada satu payment gateway | Sedang | Sedang | Multi-gateway strategy, fallback logic, monitoring availability |
| R8 | Keterlambatan pengiriman kode digital | Rendah | Tinggi | Worker yang handal, retry mechanism, monitoring antrian, SLA komitmen |

---

## 17. Kriteria Keberhasilan (Success Metrics)

### 17.1 Metrics Teknis (KPI Teknis)

| Metrik | Target Fase 1 (Bulan 7) | Target Fase 2 (Bulan 12) |
|---|---|---|
| Uptime platform | >= 99.5% | >= 99.9% |
| Response time API (P95) | < 1 detik | < 500ms |
| Waktu pengiriman kode digital | < 5 menit | < 2 menit |
| Error rate transaksi | < 1% | < 0.5% |
| Code coverage unit test | >= 70% | >= 80% |

### 17.2 Metrics Bisnis (KPI Bisnis)

| Metrik | Target Bulan 3 (Post-Launch) | Target Bulan 12 |
|---|---|---|
| Jumlah tenant aktif | 20 | 200 |
| Total GMV bulanan | IDR 100 juta | IDR 2 miliar |
| Tingkat konversi checkout | >= 60% | >= 70% |
| Tenant churn rate | < 10%/bulan | < 5%/bulan |
| NPS (Net Promoter Score) | >= 30 | >= 50 |

---

## 18. Lampiran

### Lampiran A: Referensi & Inspirasi Platform

- **Whop.com** — Platform distribusi produk digital multi-seller
- **Payhip** — Platform digital goods dengan storefront per penjual
- **Gumroad** — Marketplace digital products
- **Idcloudhost Marketplace** — Referensi lokal platform digital Indonesia

### Lampiran B: Regulasi yang Relevan

- UU Informasi dan Transaksi Elektronik (UU ITE) No. 11/2008 jo. No. 19/2016
- UU Perlindungan Data Pribadi (UU PDP) No. 27/2022
- Peraturan Bank Indonesia mengenai Penyelenggaraan Transaksi Pembayaran
- SNI ISO/IEC 27001 — Sistem Manajemen Keamanan Informasi

### Lampiran C: Glosarium Tambahan

| Istilah | Definisi |
|---|---|
| **GMV** | Gross Merchandise Value — Total nilai transaksi yang diproses platform |
| **Churn Rate** | Persentase pelanggan yang berhenti berlangganan dalam periode tertentu |
| **FIFO** | First In, First Out — Metode distribusi stok tertua digunakan pertama |
| **WAF** | Web Application Firewall — Sistem keamanan lapisan aplikasi web |
| **TOTP** | Time-based One-Time Password — Algoritma OTP berbasis waktu untuk 2FA |
| **RTO** | Recovery Time Objective — Target waktu pemulihan setelah insiden |
| **RPO** | Recovery Point Objective — Target titik data terbaru yang dapat dipulihkan |
| **NPS** | Net Promoter Score — Metrik kepuasan dan loyalitas pelanggan |
| **P95** | Percentile ke-95 — 95% request diselesaikan dalam waktu lebih cepat dari nilai ini |

---

*Dokumen ini merupakan dokumen hidup yang akan diperbarui seiring perkembangan proyek. Setiap perubahan signifikan harus melalui proses review dan persetujuan dari pemangku kepentingan terkait.*

---

**Tanda Tangan Persetujuan:**

| Peran | Nama | Tanda Tangan | Tanggal |
|---|---|---|---|
| Project Manager | | | |
| Tech Lead | | | |
| Product Owner | | | |
| Client Representative | | | |
