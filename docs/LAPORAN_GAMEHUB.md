# LAPORAN PENGEMBANGAN APLIKASI
# GameHub: Sistem Informasi Marketplace Game Digital & Layanan Top Up Multi-Tenant

> **Mata Kuliah:** Pemrograman Basis Data  
> **Kelas:** `[ISI KELAS, mis. MI 2024 A/B/C]`  
> **Anggota 1:** Arfandy Jhuliansyah (`[ISI NPM 1]`)  
> **Anggota 2:** `[ISI NAMA ANGGOTA 2]` (`[ISI NPM 2]`)  
> **Program Studi:** Manajemen Informatika  
> **Tahun:** 2026

---

## Bab 1. Pendahuluan

### 1.1 Latar Belakang
Pertumbuhan industri game digital dan layanan pengisian ulang mata uang dalam game (*top up*) mendorong munculnya banyak penjual (*reseller*) independen. Pengelolaan transaksi yang masih dilakukan secara manual menimbulkan beberapa kendala, seperti stok kode lisensi (*game key*) yang tidak sinkron, pencatatan transaksi lintas toko yang sulit diaudit, serta risiko kesalahan pengiriman produk digital.

Untuk mengatasi permasalahan tersebut, dikembangkan **GameHub** — sebuah sistem informasi marketplace game digital berbasis arsitektur **multi-tenant**. Dalam satu platform terpusat, banyak toko dapat beroperasi secara mandiri dengan isolasi data yang ketat di level basis data dan API, sementara pembeli dapat berbelanja *game key* maupun melakukan *top up* game dari berbagai toko dalam satu ekosistem.

### 1.2 Rumusan Masalah
1. Bagaimana merancang skema basis data relasional multi-tenant yang mampu mengisolasi data produk, stok lisensi, paket top up, dan transaksi antar toko?
2. Bagaimana menjaga konsistensi stok *game key* serta integritas transaksi saat terjadi pemesanan dan pembayaran secara bersamaan (*concurrency*)?
3. Bagaimana menyediakan mekanisme keamanan akses berbasis peran (*Role-Based Access Control*) serta sistem *backup* dan pemulihan (*recovery*) basis data yang terstruktur?

### 1.3 Tujuan Aplikasi
1. Membangun platform marketplace penjualan *game key* digital dan *top up* game multi-tenant menggunakan Node.js, Express.js, dan MySQL/MariaDB.
2. Menyediakan pengelolaan katalog game, stok *game key* (termasuk *bulk import* dan *masking*), serta paket nominal *top up* per toko.
3. Menjamin keamanan transaksi dan isolasi data antar tenant melalui otorisasi berbasis JWT, *row-level locking* (`FOR UPDATE`), dan audit log aktivitas.
4. Menyediakan fitur *backup* dan pemulihan basis data secara langsung dari panel administrasi maupun CLI.

### 1.4 Ruang Lingkup
- **Manajemen Multi-Tenant:** Pendaftaran dan pengelolaan toko oleh Superadmin, pemetaan admin toko melalui `tenant_users`, serta alur *onboarding* penjual (*Mulai Jualan* / buka toko).
- **Katalog Game & Game Key:** CRUD game per toko, manajemen kategori global, inventori *license key* (masking, reveal, bulk insert, sinkronisasi stok).
- **Layanan Top Up Game:** Dukungan multi-game (*Mobile Legends, Free Fire, Genshin Impact, Valorant, PUBG Mobile, Roblox, Honkai: Star Rail, Steam Wallet, Honor of Kings, CoD Mobile*), paket nominal per toko, validasi User ID & Server/Zone ID, serta konfirmasi & pengiriman.
- **Transaksi & Pembayaran:** Keranjang lintas toko, checkout dengan reservasi kunci otomatis, metode pembayaran `QRIS`, `BANK_TRANSFER`, dan `E_WALLET`, serta fitur koneksi dompet digital pembeli (`DANA`, `OVO`, `GoPay`, `ShopeePay`, `LinkAja`).
- **Keamanan, Pelaporan & Pemulihan:** RBAC, isolasi tenant, *wishlist*, ulasan terverifikasi, notifikasi, laporan CSV, *activity logs*, serta fitur *backup* & *restore* basis data `.sql`.

### 1.5 Jenis Pengguna dan Perannya
1. **Admin Utama (`SUPERADMIN`):** Mengelola seluruh platform: toko/tenant, akun pengguna, kategori game global, moderasi ulasan, pemantauan transaksi lintas toko, laporan analitik & ekspor CSV, audit log, serta *backup* dan pemulihan basis data.
2. **Admin Toko (`STORE_ADMIN`):** Mengelola satu toko spesifik yang terhubung melalui tabel `tenant_users` — meliputi profil toko, rekening/QRIS tujuan pembayaran, katalog game, *game key*, paket & order *top up*, verifikasi pembayaran, dan dashboard penjualan toko.
3. **Pembeli (`CUSTOMER`):** Menjelajah katalog game & *top up*, menyimpan produk ke *wishlist*, menghubungkan e-wallet (`DANA`/`OVO`), melakukan checkout & konfirmasi pembayaran, mengambil *game key* di *Library*, menulis ulasan terverifikasi, serta dapat mendaftar membuka toko (*Mulai Jualan*).

---

## Bab 2. Analisis Kebutuhan

### 2.1 Daftar Fitur Kontrak Proyek dan Status Realisasi

| No | Modul / Fitur | Status | Keterangan Realisasi |
|---:|---|---|---|
| 1 | Autentikasi & RBAC (`SUPERADMIN`, `STORE_ADMIN`, `CUSTOMER`) | Selesai | Register, Register Penjual, Login JWT, Bcrypt hashing, `/api/auth/me` |
| 2 | Manajemen Multi-Tenant & Onboarding Penjual | Selesai | CRUD tenant, `tenant_users`, upgrade customer ke seller (`/api/customer/open-store`) |
| 3 | Manajemen Pengguna & Kategori Global | Selesai | CRUD user, soft-disable, guard superadmin terakhir, CRUD kategori aktif |
| 4 | Katalog Game Digital & Manajemen Game Key | Selesai | CRUD game per tenant, masking key, reveal key, bulk insert, sinkronisasi stok |
| 5 | Keranjang Multi-Tenant & Checkout ACID | Selesai | Keranjang lintas toko, validasi stok/harga real-time, reservasi `FOR UPDATE` |
| 6 | Pembayaran & Pengiriman Game Key | Selesai | `QRIS`, `BANK_TRANSFER`, `E_WALLET`, konfirmasi pembeli, verifikasi admin toko |
| 7 | Layanan Top Up Game Instan Multi-Toko | Selesai | 10 game top up, 25 paket nominal lintas toko, validasi ID/Server, konfirmasi & approval |
| 8 | Koneksi E-Wallet Pembeli (`DANA`, `OVO`, dll.) | Selesai | Tabel `customer_ewallets`, hubungkan/ubah/putus koneksi di dashboard & profil |
| 9 | Wishlist, Review Terverifikasi & Notifikasi | Selesai | Wishlist persisten, ulasan hanya untuk pembeli lunas + moderasi, bell notifikasi |
| 10 | Dashboard Analitik & Laporan CSV | Selesai | Dashboard Superadmin, Store Admin, dan Customer; filter tanggal & ekspor CSV aman |
| 11 | Keamanan, Audit Log & Backup/Pemulihan Basis Data | Selesai | Security headers, `activity_logs`, backup `.sql` & restore via UI/CLI |

### 2.2 Kebutuhan Non-Fungsional
1. **Keamanan & Isolasi Data:** Password di-hash menggunakan `bcrypt`, sesi diverifikasi dengan JWT, query menggunakan *prepared statements* `mysql2`, serta `tenant_id` untuk admin toko selalu di-resolve dari JWT (`tenant_users`) untuk mencegah serangan IDOR.
2. **Integritas & Konsistensi Basis Data:** Operasi kritikal (checkout, reservasi key, konfirmasi pembayaran, pendaftaran penjual, pemrosesan order top up) dijalankan dalam transaksi SQL (`BEGIN` / `COMMIT` / `ROLLBACK`) dengan *row-level locking* `FOR UPDATE` dan *check constraints*.
3. **Ketersediaan & Pemulihan (Recoverability):** Tersedia fitur *snapshot* SQL logis (`CREATE TABLE`, `INSERT`, dan `CREATE OR REPLACE VIEW`) melalui endpoint Superadmin dan skrip CLI untuk pemulihan cepat apabila terjadi kerusakan data.
4. **Usabilitas & Responsivitas:** Antarmuka web responsif (desktop & mobile) bergaya marketplace digital modern dengan pemisahan halaman publik, ruang pembeli, workspace admin toko, dan control center superadmin.

### 2.3 Timeline Rencana dan Realisasi

| Fase | Rencana Aktivitas | Target | Status Realisasi |
|---|---|---|---|
| Fase 1 | Setup backend Express, koneksi pool MySQL, struktur proyek & halaman landing | Tahap 1 | Selesai |
| Fase 2 | Perancangan skema basis data multi-tenant, relasi FK, indeks, dan data dummy | Tahap 2 | Selesai (19 tabel + 2 view) |
| Fase 3 | Autentikasi JWT, bcrypt, RBAC, serta isolasi keamanan multi-tenant & IDOR | Tahap 3–5 | Selesai |
| Fase 4 | Dashboard Superadmin, manajemen pengguna, kategori, game, dan game key | Tahap 6–10 | Selesai |
| Fase 5 | Keranjang, checkout, pembayaran, dashboard toko/customer, review, wishlist, notifikasi, laporan | Tahap 11–18 | Selesai |
| Fase 6 | Redesign UI/UX marketplace, fitur Top Up Game, koneksi E-Wallet, Seller Onboarding & Backup/Restore | Pengayaan Final | Selesai & Teruji (19/19 suite test) |

---

## Bab 3. Perancangan Basis Data

### 3.1 Arsitektur Skema & Normalisasi
Basis data **`game_marketplace`** dirancang menggunakan engine **InnoDB** (`utf8mb4_unicode_ci`) dan memenuhi kaidah normalisasi hingga **3NF (Third Normal Form)**:
- **1NF:** Setiap kolom bernilai atomik (misal item pesanan dipisah dari `orders` ke `order_items`, daftar game key ke `game_keys`).
- **2NF:** Tidak ada ketergantungan parsial pada kunci komposit; setiap entitas memiliki primary key surrogate `id INT UNSIGNED AUTO_INCREMENT` dan relasi unik terdefinisi (`uq_tenant_users_tenant_user`, `uq_cart_items_cart_game`, `uq_wishlists_user_game`, `uq_customer_ewallets_user_provider`).
- **3NF:** Atribut non-kunci bergantung penuh pada primary key entitasnya masing-masing (misal data toko di `tenants`, kategori di `categories`, profil akun di `users`), dengan pengecualian *snapshot* historis transaksi (`price`, `subtotal`, `package_name_snapshot`) yang memang diperlukan untuk menjaga integritas akuntansi apabila harga katalog berubah di masa depan.

### 3.2 Daftar Entitas, Tabel, dan SQL View (19 Tabel + 2 View)

| No | Objek Basis Data | Tipe | Kunci & Relasi Utama | Fungsi |
|---:|---|---|---|---|
| 1 | `users` | Tabel | `id` PK, `email` UK | Akun `SUPERADMIN`, `STORE_ADMIN`, dan `CUSTOMER`. |
| 2 | `customer_ewallets` | Tabel | `id` PK, `user_id` FK (`users`) | Koneksi e-wallet pembeli (`DANA`, `OVO`, `GOPAY`, `SHOPEEPAY`, `LINKAJA`). |
| 3 | `tenants` | Tabel | `id` PK, `store_slug` UK | Data toko, deskripsi, logo, dan rekening/QRIS/e-wallet toko. |
| 4 | `tenant_users` | Tabel | `id` PK, `tenant_id` FK, `user_id` FK | Pemetaan admin toko (`STORE_ADMIN`) ke tenant yang dikelolanya. |
| 5 | `categories` | Tabel | `id` PK, `slug` UK | Kategori game global (`ACTIVE`, `INACTIVE`, `DRAFT`). |
| 6 | `games` | Tabel | `id` PK, `tenant_id` FK, `category_id` FK | Katalog game digital per toko beserta harga, diskon, dan stok. |
| 7 | `game_keys` | Tabel | `id` PK, `game_id` FK, `license_key` UK | Stok kunci lisensi digital (`AVAILABLE`, `RESERVED`, `SOLD`). |
| 8 | `carts` | Tabel | `id` PK, `user_id` FK UK | Satu keranjang belanja aktif untuk setiap pembeli. |
| 9 | `cart_items` | Tabel | `id` PK, `cart_id` FK, `game_id` FK | Rincian item dan jumlah game di keranjang pembeli. |
| 10 | `orders` | Tabel | `id` PK, `order_number` UK, `user_id` FK | Header transaksi pemesanan game key pembeli. |
| 11 | `order_items` | Tabel | `id` PK, `order_id` FK, `tenant_id` FK, `game_id` FK, `game_key_id` FK | Rincian item pesanan, subtotal, dan alokasi `game_key_id`. |
| 12 | `payments` | Tabel | `id` PK, `order_id` FK, `transaction_id` UK | Bukti metode, channel, konfirmasi bayar, dan status (`PENDING`/`SUCCESS`/`FAILED`). |
| 13 | `wishlists` | Tabel | `id` PK, `user_id` FK, `game_id` FK | Daftar game favorit pembeli. |
| 14 | `reviews` | Tabel | `id` PK, `user_id` FK, `game_id` FK, `order_id` FK | Ulasan pembeli terverifikasi (hanya order lunas) beserta moderasi. |
| 15 | `notifications` | Tabel | `id` PK, `user_id` FK | Notifikasi aktivitas transaksi untuk pembeli, toko, dan superadmin. |
| 16 | `activity_logs` | Tabel | `id` PK, `user_id` FK | Audit trail aktivitas keamanan, transaksi, e-wallet, backup, dan restore. |
| 17 | `topup_games` | Tabel | `id` PK, `slug` UK | Master game top up (`Mobile Legends`, `Free Fire`, `Genshin Impact`, dll.). |
| 18 | `topup_packages` | Tabel | `id` PK, `tenant_id` FK, `topup_game_id` FK | Paket nominal, harga, dan diskon layanan top up milik toko. |
| 19 | `topup_orders` | Tabel | `id` PK, `order_number` UK, `user_id` FK, `tenant_id` FK, `topup_game_id` FK, `topup_package_id` FK | Transaksi top up (`game_user_id`, `server_id`, metode bayar, referensi kirim). |
| 20 | `v_public_game_catalog` | SQL View | Join `games`, `tenants`, `categories` | Katalog game aktif beserta harga final setelah diskon untuk tampilan publik. |
| 21 | `v_store_sales_summary` | SQL View | Agregasi `tenants`, `games`, `order_items`, `orders` | Ringkasan total game, jumlah order lunas, dan omzet per toko. |

### 3.3 Ringkasan Relasi Entitas Utama (ERD)
- `users (1) ── (N) tenant_users (N) ── (1) tenants` *(relasi admin ke toko multi-tenant)*
- `users (1) ── (N) customer_ewallets`, `carts (1:1)`, `wishlists`, `notifications`, `activity_logs`
- `tenants (1) ── (N) games (N) ── (1) categories` dan `games (1) ── (N) game_keys`
- `users (1) ── (N) orders (1) ── (N) order_items (1) ── (0..1) game_keys` serta `orders (1) ── (N) payments`
- `topup_games (1) ── (N) topup_packages (N) ── (1) tenants`
- `topup_packages (1) ── (N) topup_orders` yang terhubung ke `users`, `tenants`, dan `topup_games`

*(Diagram ERD Mermaid lengkap dan deskripsi kolom tersedia di [SKEMA_DATABASE_GAMEHUB.md](file:///d:/GAMEDIGITAL/database/SKEMA_DATABASE_GAMEHUB.md) serta definisi DDL di [database.sql](file:///d:/GAMEDIGITAL/database/database.sql)).*

---

## Bab 4. Perancangan Aplikasi

### 4.1 Arsitektur Aplikasi
Aplikasi menerapkan pola **Layered Architecture** pada backend (`routes` → `middleware` → `controllers` → `services`/`models` → `config/database.js`) dan **Multi-Page Application (MPA)** Vanilla JavaScript ES6+ (`apiFetch` wrapper + JWT Bearer auth) pada frontend yang disajikan langsung oleh Express static middleware (`backend/app.js`).

### 4.2 Rancangan Antarmuka & Modul Halaman
- **Publik:** Beranda Marketplace (`index.html`), Katalog Game (`pages/public/games.html`), Detail Game & Review (`pages/public/game-detail.html`), Top Up Game (`pages/public/topup.html`), Keranjang (`pages/public/cart.html`), dan Pendaftaran Penjual (`pages/public/berjualan.html`).
- **Autentikasi:** Login (`pages/auth/login.html`) dan Register (`pages/auth/register.html`).
- **Pembeli (`CUSTOMER`):** Dashboard Pembeli, Riwayat Pesanan, Riwayat Top Up, Checkout, Pembayaran, Game Library, Game Key, Wishlist, Notifikasi, Toko Pilihan, dan Profil + E-Wallet.
- **Admin Toko (`STORE_ADMIN`):** Dashboard Toko, Manajemen Game, Manajemen Game Key, Manajemen Top Up Toko (Paket & Order), Order Toko, Moderasi/Daftar Review, dan Profil Toko.
- **Admin Utama (`SUPERADMIN`):** Dashboard Platform, Manajemen Toko, Pengguna, Kategori, Game Global, Monitoring Top Up, Moderasi Review, Transaksi, Laporan & Ekspor CSV, serta Keamanan & Backup Basis Data.

### 4.3 Modul REST API Backend (`backend/app.js`)
Backend menyediakan 19 modul route REST API dengan prefix `/api`:
- **Autentikasi & Tenant:** `authRoutes.js` (`/api/auth/*`), `tenantRoutes.js`, `userRoutes.js`, `categoryRoutes.js`
- **Katalog & Inventori:** `gameRoutes.js`, `gameKeyRoutes.js`, `topupRoutes.js`
- **Keranjang, Order & Pembayaran:** `cartRoutes.js`, `checkoutRoutes.js`, `orderRoutes.js`, `paymentRoutes.js`, `customerRoutes.js` *(profil, e-wallet, dan daftar buka toko)*
- **Interaksi, Analitik & Pemulihan:** `wishlistRoutes.js`, `reviewRoutes.js`, `notificationRoutes.js`, `reportRoutes.js`, `storeDashboardRoutes.js`, `superadminDashboardRoutes.js`, `backupRoutes.js` (`/api/admin/backups/*`)

---

## Bab 5. Implementasi

### 5.1 Lingkungan & Teknologi
- **Runtime & Framework:** Node.js, Express.js (`^4.21.2`), `dotenv`, `cors`
- **Database Driver:** `mysql2/promise` (`^3.11.5`) dengan connection pool (`connectionLimit: 10`) pada MariaDB 10.4 / MySQL (XAMPP)
- **Autentikasi & Kriptografi:** `jsonwebtoken` (`^9.0.3`), `bcrypt` (`^6.0.0`)
- **Frontend:** HTML5, CSS3, Vanilla JavaScript ES6+, Fetch API

### 5.2 Implementasi Transaksi Basis Data (ACID & Locking)
- **Checkout Game Key (`backend/services/checkoutService.js`):** Membuka transaksi, mengunci baris `games` dan `game_keys` dengan `SELECT ... FOR UPDATE`, mengubah status key dari `AVAILABLE` → `RESERVED`, membuat `orders` dan `order_items`, membersihkan `cart_items`, lalu `COMMIT` (atau `ROLLBACK` bila stok kurang).
- **Verifikasi Pembayaran (`backend/services/paymentService.js`):** Mengubah status `payments` menjadi `SUCCESS`, `game_keys` menjadi `SOLD`, dan `orders` menjadi `COMPLETED` secara atomik; atau mengembalikan `game_keys` ke `AVAILABLE` jika pembayaran gagal.
- **Top Up Game (`backend/services/topupService.js`):** Menghitung harga final setelah diskon di server, membuat nomor order unik (`TOP-YYYYMMDD-XXXXXX`), mengirim notifikasi multi-role, dan mencatat referensi pengiriman saat diselesaikan admin toko.

---

## Bab 6. Keamanan dan Pemulihan

### 6.1 Mekanisme Keamanan Aplikasi & Basis Data
1. **Autentikasi & Enkripsi:** Password pengguna selalu di-hash menggunakan `bcrypt` (10 salt rounds) dan tidak pernah dikembalikan dalam response API. Sesi pengguna dilindungi token JWT bertanda tangan secret key (`authMiddleware.js`).
2. **Otorisasi RBAC & Anti-IDOR Multi-Tenant:**
   - Middleware `authorizeRoles(...)` membatasi akses endpoint per peran.
   - Middleware `resolveTenant` selalu mencari `tenant_id` dari tabel `tenant_users` berdasarkan `req.user.userId` di JWT; manipulasi parameter `tenant_id` atau `user_id` dari body/query frontend diabaikan atau ditolak (`403`/`404`).
   - Pesanan lintas beberapa toko tidak dapat disetujui secara sepihak oleh satu admin toko.
3. **Proteksi Query & Lisensi:** Seluruh query SQL menggunakan *parameterized queries* (`?` placeholders) untuk mencegah SQL Injection. Daftar `game_keys` di endpoint manajemen selalu di-mask (`license_key_masked`), sedangkan *plain key* hanya terbuka lewat endpoint `/reveal` yang diautentikasi.
4. **Security Headers & CSV Injection Guard:** `app.js` menonaktifkan header `X-Powered-By` serta menambahkan `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, dan `Referrer-Policy`. Ekspor laporan CSV melindungi sel dari *formula injection*.
5. **Audit Trail:** Aktivitas sensitif (login, pembuatan order, pembayaran sukses/gagal, top up, koneksi e-wallet, pembuatan & pemulihan backup) dicatat di tabel `activity_logs`.

### 6.2 Mekanisme Pemulihan Basis Data (Backup & Recovery)
- **Logical SQL Backup (`backend/services/backupService.js`, `database/backup.js`):** Mengekspor definisi DDL (`SHOW CREATE TABLE` & `SHOW CREATE VIEW`) serta seluruh baris data menggunakan escaping aman ke file `.sql` di direktori `database/backups/` dengan perlindungan *path traversal*.
- **Pemulihan / Restore (`database/restore.js` & UI Superadmin `security-backup.html`):** Menjalankan ulang snapshot `.sql` dengan pengaturan `FOREIGN_KEY_CHECKS = 0` sementara untuk memulihkan seluruh 19 tabel dan 2 view ke kondisi titik snapshot, lalu mencatat kejadian `DATABASE_RESTORED` ke `activity_logs`.
- **Perintah CLI:** `npm run db:backup` untuk membuat snapshot baru dan `npm run db:restore <nama_file.sql>` untuk pemulihan darurat dari terminal.

---

## Bab 7. Pengujian

Pengujian dilakukan menggunakan **19 suite pengujian otomatis** berbasis Node.js `assert/strict` (`test/run-all-tests.js`) yang otomatis melakukan *reset & seed* basis data bersih sebelum setiap suite berjalan:

1. `backup-recovery.test.js` — Header keamanan, otorisasi Superadmin, *path-traversal guard*, pembuatan snapshot SQL, unduh `.sql`, dan verifikasi pemulihan data (*restore*).
2. `cart-management.test.js` — Keranjang multi-tenant, validasi harga/stok, isolasi kepemilikan & IDOR.
3. `category-management.test.js` — CRUD kategori, slug otomatis, proteksi kategori yang masih dipakai game.
4. `checkout-order-management.test.js` — Preview checkout, pembuatan order, reservasi key, visibilitas admin.
5. `customer-dashboard.test.js` — Ringkasan dashboard pembeli, library, profil, dan kontrol akses.
6. `customer-ewallet.test.js` — Koneksi e-wallet (`DANA`, `OVO`), normalisasi nomor `+62`, isolasi user, dan pemutusan koneksi.
7. `game-key-management.test.js` — Masking key, reveal key, bulk insert anti-duplikat, proteksi key `SOLD`, IDOR tenant.
8. `game-management.test.js` — CRUD game multi-tenant, katalog publik, validasi input & keamanan injeksi.
9. `notification-management.test.js` — Pembuatan notifikasi lintas role, mark read, delete, isolasi IDOR.
10. `payment-management.test.js` — Pembuatan pembayaran, simulasi sukses/gagal, proteksi double submit.
11. `report-management.test.js` — Laporan agregasi, filter, ekspor CSV aman, validasi rentang tanggal.
12. `review-management.test.js` — Validasi pembelian terverifikasi, moderasi Superadmin, agregasi rating.
13. `security.test.js` — Uji autentikasi, otorisasi role, isolasi tenant, dan pencegahan IDOR.
14. `seller-onboarding.test.js` — Upgrade akun customer menjadi toko (`open-store`) & pendaftaran penjual langsung.
15. `store-admin-dashboard.test.js` — Isolasi metrik penjualan dan inventori per toko.
16. `superadmin-dashboard.test.js` — Validasi metrik platform & pembatasan role.
17. `topup-management.test.js` — Katalog top up publik, validasi server/zone ID, CRUD paket toko, approval/reject order.
18. `user-management.test.js` — CRUD pengguna, soft-disable, guard Superadmin terakhir.
19. `wishlist-management.test.js` — Tambah/hapus wishlist, anti-duplikat, isolasi JWT.

*(Catatan: Terdapat 19 suite pada `test/*.test.js` — `npm test` mengeksekusi seluruh file `.test.js` dan menghasilkan status **ALL TESTS PASSED**).*

---

## Bab 8. Perkembangan Aplikasi

Aplikasi berkembang melalui beberapa fase utama:
- **Fondasi Awal (Tahap 1–2):** Backend REST API dasar, pool MySQL, landing page awal, dan 15 tabel dasar marketplace multi-tenant.
- **Keamanan & Modul Inti (Tahap 3–13):** Implementasi JWT, RBAC, isolasi `tenant_users`, dashboard per peran, CRUD game & key, keranjang lintas toko, checkout dengan reservasi key, dan alur verifikasi pembayaran.
- **Fitur Interaksi & Analitik (Tahap 14–18):** Wishlist, review terverifikasi dengan moderasi, pusat notifikasi + activity logs, dan laporan penjualan + ekspor CSV.
- **Pengembangan Lanjutan & Finalisasi:** Redesign antarmuka marketplace modern (biru-putih), penambahan modul **Top Up Game** (`topup_games`, `topup_packages`, `topup_orders`), fitur **Mulai Jualan / Seller Onboarding**, fitur **Hubungkan E-Wallet (`DANA`/`OVO`)**, SQL Views, serta modul **Keamanan & Pemulihan Basis Data (Backup & Restore)**.

---

## Bab 9. Panduan Penggunaan

### 9.1 Instalasi & Menjalankan Aplikasi
1. Pastikan **Node.js** dan **XAMPP (MySQL/MariaDB)** terpasang dan service **MySQL** menyala.
2. Import file `database/database.sql` ke MySQL melalui phpMyAdmin (`http://localhost/phpmyadmin`).
3. Sesuaikan konfigurasi koneksi pada file `.env` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=game_marketplace`, `JWT_SECRET`).
4. Jalankan `npm install`, lalu jalankan server dengan `npm start` atau `npm run dev`.
5. Buka `http://localhost:5000` di browser.

### 9.2 Panduan Pengguna per Peran
- **Pembeli (`CUSTOMER`):**
  1. Login di `/pages/auth/login.html` (akun uji: `customer@gamehub.local` / `password123`) atau daftar akun baru.
  2. Beli *Game Key* lewat Katalog → `+ Keranjang` → Checkout → Pembayaran → konfirmasi bayar → ambil key di menu **Game Key**.
  3. Beli *Top Up Game* di `/pages/public/topup.html`: pilih game, isi User ID (+ Zone/Server), pilih nominal & toko, pilih metode bayar, dan pantau status di **Riwayat Top Up**.
  4. Hubungkan **DANA/OVO** dari dropdown akun atau halaman **Profil**, serta buka toko sendiri melalui menu **Mulai Jualan**.
- **Admin Toko (`STORE_ADMIN`):**
  1. Login dengan akun toko (mis. `admin.nusantara@gamehub.local` / `password123`).
  2. Kelola katalog game & import lisensi pada menu **Game Toko** dan **Game Key**.
  3. Kelola paket nominal & proses order top up masuk (`Selesaikan` / `Tolak`) di menu **Top Up Toko**.
  4. Verifikasi pembayaran order game key di menu **Transaksi**.
- **Superadmin (`SUPERADMIN`):**
  1. Login (`superadmin@gamehub.local` / `password123`).
  2. Kelola toko, pengguna, kategori, moderasi ulasan, pantau transaksi, dan ekspor laporan CSV.
  3. Gunakan menu **Keamanan & Backup** (`/pages/superadmin/security-backup.html`) untuk membuat snapshot `.sql`, mengunduh backup, memulihkan database, dan memantau audit log.

---

## Bab 10. Penutup dan Lampiran

### 10.1 Kesimpulan
Sistem informasi **GameHub** berhasil dibangun dan diuji sebagai aplikasi marketplace *game key* digital dan *top up* game berbasis **multi-tenant**. Seluruh kebutuhan fungsional, aturan isolasi tenant, transaksi ACID berbasis `FOR UPDATE`, keamanan akses, serta mekanisme *backup* dan pemulihan basis data telah terimplementasi dan lulus seluruh suite pengujian otomatis.

### 10.2 Saran Pengembangan
- Integrasi *payment gateway* produksi (Midtrans/Xendit) dengan verifikasi *webhook signature*.
- Pengiriman notifikasi otomatis melalui email SMTP dan WhatsApp API.
- Penjadwalan *automated backup* harian ke *cloud object storage* (S3/MinIO).

### 10.3 Lampiran
- Skema & DDL Basis Data: `database/database.sql` & `database/SKEMA_DATABASE_GAMEHUB.md`
- Skrip Backup & Restore CLI: `database/backup.js` & `database/restore.js`
- Daftar Pengujian Otomatis: `test/run-all-tests.js` dan seluruh file `test/*.test.js`
