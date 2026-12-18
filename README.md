# GameHub

Fondasi **Sistem Informasi Penjualan Game Online Berbasis Multi-Tenant**. Tahap 1 menyediakan backend Express, koneksi pool MySQL, REST API sederhana, dan landing page frontend Vanilla JavaScript. Tahap 2 menambahkan skema database marketplace multi-tenant, relasi, index, data dummy, dan query testing.

## Model Marketplace Multi-Tenant

GameHub menggunakan satu platform marketplace dengan banyak toko, seperti konsep marketplace umum:

- **Admin Utama (`SUPERADMIN`)** mengelola platform secara keseluruhan: toko, akun, kategori, katalog global, transaksi, dan moderasi.
- **Admin Toko (`STORE_ADMIN`)** mengelola satu toko yang terhubung melalui `tenant_users`: game, game key, profil toko, pesanan, dashboard, dan review toko tersebut.
- **Pembeli (`CUSTOMER`)** menjelajah katalog lintas toko, memakai keranjang, checkout, membayar, menerima game key, dan memberi review setelah pembelian terverifikasi.

Label bisnis tersebut hanya mengubah tampilan. Nilai role internal tetap `SUPERADMIN`, `STORE_ADMIN`, dan `CUSTOMER` agar kompatibel dengan JWT dan API.

Aturan isolasi tenant ditegakkan di backend. `STORE_ADMIN` tidak menerima `tenant_id` dari frontend sebagai sumber izin; tenant selalu dicari dari JWT user melalui tabel `tenant_users`. Pembeli tidak dapat mengakses dashboard toko atau data admin.

## Teknologi

- HTML5, CSS3, Vanilla JavaScript ES6+, Fetch API
- Node.js dan Express.js
- REST API, dotenv, cors, mysql2/promise
- JWT dengan `jsonwebtoken` dan password hashing dengan `bcrypt`
- MySQL/MariaDB melalui XAMPP dan phpMyAdmin
- nodemon untuk development

## Struktur Project

```text
game-marketplace/
├── backend/
│   ├── config/database.js
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── uploads/
│   ├── app.js
│   └── server.js
├── frontend/
│   ├── assets/css/style.css
│   ├── assets/js/app.js
│   ├── assets/images/
│   ├── pages/
│   └── index.html
├── database/database.sql
├── .env
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Folder `controllers`, `middleware`, `models`, `routes`, `services`, dan `utils` disiapkan untuk tahap berikutnya. Database sudah memiliki tabel katalog dan transaksi untuk fondasi data, tetapi fitur login, JWT, CRUD game, dashboard, checkout, dan pembayaran belum dibuat.

## Prasyarat

1. Install Node.js versi LTS dari [nodejs.org](https://nodejs.org/). Verifikasi instalasi:

   ```bash
   node --version
   npm --version
   ```

2. Install XAMPP yang menyediakan MySQL atau MariaDB dan phpMyAdmin.

## Instalasi Dependency

Buka terminal pada folder project, lalu jalankan:

```bash
npm install
```

## Menyiapkan Database

1. Buka XAMPP Control Panel.
2. Klik **Start** pada Apache dan MySQL.
3. Buka `http://localhost/phpmyadmin`.
4. Pilih tab **Import**, pilih `database/database.sql`, lalu klik **Import**.
5. Script membuat database, seluruh tabel Tahap 2, constraint, index, dan data dummy.

Alternatif melalui tab SQL:

```sql
CREATE DATABASE IF NOT EXISTS game_marketplace
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### Ringkasan Tabel

- `users`, `tenants`, dan `tenant_users`: user, toko, dan hubungan admin dengan toko.
- `categories`, `games`, dan `game_keys`: katalog game per tenant dan lisensi digital.
- `carts` dan `cart_items`: keranjang aktif customer.
- `orders`, `order_items`, dan `payments`: struktur transaksi lintas tenant.
- `reviews`: ulasan customer untuk game pada order.

Semua game memiliki `tenant_id`. Data dummy menyediakan 3 tenant, masing-masing dengan 3 game dan game key, serta admin toko pada `tenant_users`.

## Konfigurasi Environment

Salin `.env.example` menjadi `.env` jika file `.env` belum tersedia. Sesuaikan nilainya dengan konfigurasi MySQL lokal:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=game_marketplace
JWT_SECRET=your_secret_key
```

`.env` tidak boleh di-commit karena sudah tercantum dalam `.gitignore`.

## Menjalankan Backend

Mode development dengan nodemon:

```bash
npm run dev
```

Mode biasa:

```bash
npm start
```

Jika berhasil, terminal menampilkan:

```text
Game Marketplace API running on port 5000
```

Jika MySQL XAMPP aktif, server juga menampilkan:

```text
Database connected successfully.
```

Jika koneksi gagal, server menampilkan pesan `Database connection failed` beserta penyebab dari MySQL.

## Membuka Frontend

Buka `frontend/index.html` langsung di browser. Untuk status `API online` pada footer, pastikan backend sedang berjalan pada port 5000. Frontend menggunakan Fetch API untuk memanggil backend.

## Test API

Buka `http://localhost:5000/api` di browser atau gunakan curl:

```bash
curl http://localhost:5000/api
```

Response yang diharapkan:

```json
{
  "success": true,
  "message": "Game Marketplace API is running"
}
```

Tahap 1 selesai pada fondasi ini. Fitur bisnis tahap lanjutan belum diimplementasikan.

## Testing Database

Bagian akhir `database/database.sql` berisi query untuk menampilkan toko, game, game berdasarkan tenant, admin beserta toko, game beserta kategori, dan jumlah game key yang tersedia. Contoh filter multi-tenant:

```sql
SELECT * FROM games WHERE tenant_id = 1;
```

Tahap 2 selesai pada database dan konfigurasi koneksi ini.

## Authentication Tahap 3

Endpoint authentication yang tersedia:

```text
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
GET  /api/auth/test
GET  /api/auth/test-superadmin
GET  /api/auth/test-admin
GET  /api/auth/test-customer
```

Endpoint yang dilindungi menggunakan header:

```text
Authorization: Bearer JWT_TOKEN
```

Register selalu membuat role `CUSTOMER`; field `role` dari request diabaikan. Password di-hash dengan bcrypt dan tidak dikembalikan dalam response. Halaman auth tersedia pada `frontend/pages/auth/login.html` dan `frontend/pages/auth/register.html`.

Data dummy menggunakan password `password123` hanya untuk testing lokal, bukan untuk production.

Tahap 3 selesai pada authentication dan authorization ini. CRUD game, dashboard, checkout, pembayaran, dan fitur toko belum diimplementasikan.

## Security Multi-Tenant Tahap 4/5

Tenant admin di-resolve dari JWT melalui tabel `tenant_users`, bukan dari parameter URL, body, atau query. Middleware `resolveTenant` mengisi `req.tenantId` dan menolak akun `STORE_ADMIN` yang belum terhubung ke toko. Endpoint `/api/tenants/:id` dan pengelolaan admin tenant hanya dapat digunakan oleh `SUPERADMIN`; `STORE_ADMIN` menggunakan endpoint `/api/tenants/my-store`.

Semua query tenant menggunakan parameterized query mysql2. Field `tenant_id` dari request tidak digunakan sebagai sumber authorization, dan data tenant lain menghasilkan `403` tanpa membocorkan detail kepemilikan.

Jalankan automated security test dengan database seed aktif:

```bash
npm run test:security
```

Test mencakup login SUPERADMIN, dua STORE_ADMIN, CUSTOMER, akses toko sendiri, penolakan IDOR GET/PUT/DELETE lintas tenant, manipulasi `tenant_id`, public stores, dan role denial.

## Dashboard Superadmin Tahap 6

Dashboard superadmin tersedia di `frontend/pages/superadmin/dashboard.html` dan hanya dapat memuat data setelah `/api/auth/me` memverifikasi role `SUPERADMIN`. Dashboard menampilkan statistik pengguna, toko, game, order, revenue, grafik penjualan, ringkasan toko, pesanan terbaru, game terlaris, dan toko terlaris.

Endpoint dashboard yang dilindungi `authMiddleware` dan `authorizeRoles('SUPERADMIN')`:

```text
GET /api/superadmin/dashboard/summary?period=all|today|7d|30d
GET /api/superadmin/dashboard/sales?period=all|today|7d|30d
GET /api/superadmin/dashboard/tenants?period=all|today|7d|30d
GET /api/superadmin/dashboard/recent-orders?period=all|today|7d|30d
GET /api/superadmin/dashboard/top-games?period=all|today|7d|30d
GET /api/superadmin/dashboard/top-stores?period=all|today|7d|30d
```

Jalankan test endpoint dashboard dengan:

```bash
npm run test:dashboard
```

Revenue hanya menghitung order `PAID` dan bukan order `CANCELLED`. Dashboard tidak membuat tabel baru dan tidak mengubah data marketplace.

## Manajemen Pengguna Superadmin Tahap 7

Halaman manajemen pengguna tersedia di `frontend/pages/superadmin/users.html`. Halaman dan API hanya dapat digunakan oleh `SUPERADMIN`. Fitur yang tersedia adalah pencarian, filter role/status, pagination, detail pengguna, tambah/edit akun, penggantian password, perubahan status, soft-disable, serta relasi `STORE_ADMIN` dengan tenant.

Endpoint pengguna:

```text
GET    /api/users?search=&role=&status=&page=1&limit=10
GET    /api/users/:id
POST   /api/users
PUT    /api/users/:id
PATCH  /api/users/:id/password
PATCH  /api/users/:id/status
DELETE /api/users/:id
```

Password selalu di-hash dengan bcrypt dan tidak pernah dikirim ke frontend. Role, status, email, dan tenant divalidasi backend. `STORE_ADMIN` wajib memiliki relasi pada `tenant_users`, sedangkan tenant dari request diabaikan untuk `CUSTOMER`. Penghapusan pengguna diperlakukan sebagai soft-disable agar order dan data terkait tidak terhapus. SUPERADMIN aktif terakhir tidak dapat dinonaktifkan.

Jalankan pengujian Tahap 7 dengan:

```bash
npm run test:users
```

## Manajemen Kategori Game Superadmin Tahap 8

Halaman kategori global tersedia di `frontend/pages/superadmin/categories.html`. Hanya `SUPERADMIN` yang dapat melihat dan mengubah kategori. Fitur yang tersedia meliputi search, filter status, pagination, slug otomatis, tambah/edit kategori, detail, aktivasi/nonaktivasi, serta penghapusan kategori yang belum digunakan game.

Endpoint kategori:

```text
GET    /api/categories?search=&status=&page=1&limit=10
GET    /api/categories/:id
POST   /api/categories
PUT    /api/categories/:id
PATCH  /api/categories/:id/status
DELETE /api/categories/:id
```

Kolom `categories.status` menggunakan nilai `ACTIVE` atau `INACTIVE`. Migrasi tambahan tersedia di `database/alter-categories-status.sql`; seed kategori juga mencakup Action, Adventure, RPG, Sports, Simulation, Strategy, Horror, Racing, FPS, dan Open World. Kategori yang masih direferensikan `games.category_id` tidak dapat dihapus, dan helper `validateActiveCategory()` disiapkan untuk validasi game pada tahap berikutnya.

Jalankan test Tahap 8 dengan:

```bash
npm run test:categories
```

## CRUD Game Multi-Tenant Tahap 9

Halaman game tersedia untuk tiga konteks:

```text
frontend/pages/superadmin/games.html  # semua tenant, SUPERADMIN
frontend/pages/admin/games.html       # tenant sendiri, STORE_ADMIN
frontend/pages/public/games.html      # katalog publik tanpa login
```

Endpoint game:

```text
GET    /api/games
GET    /api/games/my-store
GET    /api/games/:id
POST   /api/games
PUT    /api/games/:id
PATCH  /api/games/:id/status
DELETE /api/games/:id
GET    /api/public/games
GET    /api/public/games/:id
GET    /api/public/categories
```

STORE_ADMIN selalu di-resolve melalui JWT -> `tenant_users` -> `tenant_id`; `tenant_id` dari body/query tidak dapat memindahkan kepemilikan game. Kategori game baru harus `ACTIVE`, harga/diskon/stock divalidasi backend, slug dibuat otomatis, dan operasi lintas tenant ditolak dengan response aman. Game yang memiliki order, game key, review, atau cart akan dinonaktifkan saat dihapus, bukan dihapus permanen.

Kolom `games.status` sekarang mendukung `ACTIVE`, `INACTIVE`, dan `DRAFT`. Migrasi tersedia di `database/alter-games-status.sql`.

Jalankan test Tahap 9 dengan:

```bash
npm run test:games
```

## Manajemen Game Key Tahap 10

Halaman inventory key tersedia di:

```text
frontend/pages/superadmin/game-keys.html
frontend/pages/admin/game-keys.html
```

Endpoint game key:

```text
GET    /api/game-keys
GET    /api/game-keys/my-store
GET    /api/game-keys/stats
GET    /api/game-keys/:id
POST   /api/game-keys
POST   /api/game-keys/bulk
POST   /api/game-keys/:id/reveal
DELETE /api/game-keys/:id
```

Daftar dan detail selalu mengembalikan `license_key_masked`. Plain key hanya tersedia melalui endpoint reveal untuk `SUPERADMIN` atau `STORE_ADMIN` pemilik game, tidak dicatat ke log, URL, localStorage, atau sessionStorage. Customer tidak memiliki akses ke endpoint management.

Ownership STORE_ADMIN diturunkan dari `tenant_users` melalui `games.tenant_id`; tidak ada `tenant_id` pada tabel `game_keys`. Bulk insert memakai transaction, deduplicate input, unique constraint existing pada `license_key`, dan sinkronisasi `games.stock` dengan jumlah key `AVAILABLE`. Helper `reserveAvailableKey()` memakai `FOR UPDATE` untuk fondasi reservation tahap checkout.

Jalankan test Tahap 10 dengan:

```bash
npm run test:game-keys
```
