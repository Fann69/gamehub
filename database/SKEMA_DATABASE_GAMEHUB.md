# Skema Database GameHub

## 1. Deskripsi Sistem

GameHub adalah marketplace game digital dan layanan top up game berbasis **multi-tenant**. Satu platform memiliki banyak toko. Setiap toko memiliki katalog game, game key, paket nominal top up, pesanan, dan konfigurasi pembayaran sendiri.

Peran pengguna:

- `SUPERADMIN`: mengelola seluruh platform, toko, kategori, pengguna, moderasi ulasan, laporan, audit log, dan backup/pemulihan basis data.
- `STORE_ADMIN`: mengelola satu toko melalui `tenant_users` (katalog game, game key, paket & order top up, transaksi, ulasan, dan profil toko).
- `CUSTOMER`: menjelajah katalog & top up game, menghubungkan e-wallet (`DANA`/`OVO`/dll), mengelola keranjang & wishlist, checkout, membayar, menerima game key / top up, dan memberi ulasan.

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ TENANT_USERS : memiliki
    TENANTS ||--o{ TENANT_USERS : menghubungkan
    USERS ||--o{ CUSTOMER_EWALLETS : menghubungkan
    TENANTS ||--o{ GAMES : memiliki
    CATEGORIES ||--o{ GAMES : mengelompokkan
    GAMES ||--o{ GAME_KEYS : menyediakan
    USERS ||--o| CARTS : memiliki
    CARTS ||--o{ CART_ITEMS : berisi
    GAMES ||--o{ CART_ITEMS : dipilih
    USERS ||--o{ ORDERS : membuat
    ORDERS ||--o{ ORDER_ITEMS : memiliki
    TENANTS ||--o{ ORDER_ITEMS : menerima
    GAMES ||--o{ ORDER_ITEMS : dipesan
    GAME_KEYS ||--o| ORDER_ITEMS : dialokasikan
    ORDERS ||--o{ PAYMENTS : dibayar
    USERS ||--o{ WISHLISTS : menyimpan
    GAMES ||--o{ WISHLISTS : disimpan
    USERS ||--o{ REVIEWS : menulis
    GAMES ||--o{ REVIEWS : menerima
    ORDERS ||--o{ REVIEWS : memvalidasi
    USERS ||--o{ NOTIFICATIONS : menerima
    USERS ||--o{ ACTIVITY_LOGS : menghasilkan
    TOPUP_GAMES ||--o{ TOPUP_PACKAGES : memiliki
    TENANTS ||--o{ TOPUP_PACKAGES : menawarkan
    USERS ||--o{ TOPUP_ORDERS : memesan
    TENANTS ||--o{ TOPUP_ORDERS : memproses
    TOPUP_GAMES ||--o{ TOPUP_ORDERS : dituju
    TOPUP_PACKAGES ||--o{ TOPUP_ORDERS : dipilih

    USERS {
        int id PK
        varchar name
        varchar email UK
        varchar password
        enum role
        varchar phone
        enum status
    }
    CUSTOMER_EWALLETS {
        int id PK
        int user_id FK
        enum provider
        varchar account_number
        varchar account_name
        enum status
    }
    TENANTS {
        int id PK
        varchar store_name
        varchar store_slug UK
        text description
        varchar logo
        varchar bank_name
        varchar bank_account
        varchar bank_account_name
        varchar ewallet_name
        varchar ewallet_account
        varchar qris_image
        enum status
    }
    TENANT_USERS {
        int id PK
        int tenant_id FK
        int user_id FK
    }
    CATEGORIES {
        int id PK
        varchar name
        varchar slug UK
        text description
        enum status
    }
    GAMES {
        int id PK
        int tenant_id FK
        int category_id FK
        varchar name
        varchar slug
        decimal price
        decimal discount
        int stock
        varchar image
        enum status
    }
    GAME_KEYS {
        int id PK
        int game_id FK
        varchar license_key UK
        enum status
        datetime sold_at
    }
    CARTS {
        int id PK
        int user_id FK UK
    }
    CART_ITEMS {
        int id PK
        int cart_id FK
        int game_id FK
        int quantity
        decimal price
    }
    ORDERS {
        int id PK
        varchar order_number UK
        int user_id FK
        decimal total_amount
        enum status
        enum payment_status
    }
    ORDER_ITEMS {
        int id PK
        int order_id FK
        int tenant_id FK
        int game_id FK
        int game_key_id FK
        int quantity
        decimal price
        decimal subtotal
    }
    PAYMENTS {
        int id PK
        int order_id FK
        enum payment_method
        varchar payment_channel
        datetime customer_confirmed_at
        varchar transaction_id UK
        decimal amount
        enum status
        datetime paid_at
    }
    WISHLISTS {
        int id PK
        int user_id FK
        int game_id FK
    }
    REVIEWS {
        int id PK
        int user_id FK
        int game_id FK
        int order_id FK
        tinyint rating
        text comment
        enum status
    }
    NOTIFICATIONS {
        int id PK
        int user_id FK
        varchar type
        varchar title
        varchar message
        boolean is_read
    }
    ACTIVITY_LOGS {
        int id PK
        int user_id FK
        varchar action
        varchar entity_type
        int entity_id
        varchar description
    }
    TOPUP_GAMES {
        int id PK
        varchar name
        varchar slug UK
        varchar publisher
        varchar currency_name
        varchar image
        tinyint requires_server
        enum status
    }
    TOPUP_PACKAGES {
        int id PK
        int tenant_id FK
        int topup_game_id FK
        varchar package_name
        int nominal_amount
        decimal price
        decimal discount
        enum status
    }
    TOPUP_ORDERS {
        int id PK
        varchar order_number UK
        int user_id FK
        int tenant_id FK
        int topup_game_id FK
        int topup_package_id FK
        varchar game_user_id
        varchar server_id
        decimal amount
        enum payment_method
        varchar payment_channel
        enum status
        enum payment_status
    }
```

## 3. Ringkasan Tabel & View (19 Tabel + 2 View)

| No | Objek Basis Data | Tipe | Fungsi |
|---:|---|---|---|
| 1 | `users` | Tabel | Menyimpan akun `SUPERADMIN`, `STORE_ADMIN`, dan `CUSTOMER`. |
| 2 | `customer_ewallets` | Tabel | Menyimpan koneksi e-wallet customer (`DANA`, `OVO`, `GOPAY`, `SHOPEEPAY`, `LINKAJA`). |
| 3 | `tenants` | Tabel | Menyimpan data toko, logo, kontak, dan rekening/QRIS tujuan pembayaran toko. |
| 4 | `tenant_users` | Tabel | Menghubungkan admin toko dengan toko (`tenant_id`) yang dikelolanya. |
| 5 | `categories` | Tabel | Menyimpan kategori game global (`ACTIVE`, `INACTIVE`, `DRAFT`). |
| 6 | `games` | Tabel | Menyimpan katalog game digital milik toko tertentu. |
| 7 | `game_keys` | Tabel | Menyimpan lisensi game digital (`AVAILABLE`, `RESERVED`, `SOLD`). |
| 8 | `carts` | Tabel | Menyimpan satu keranjang aktif per customer. |
| 9 | `cart_items` | Tabel | Menyimpan game dan jumlah item pada keranjang. |
| 10 | `orders` | Tabel | Menyimpan transaksi pesanan game key customer. |
| 11 | `order_items` | Tabel | Menyimpan rincian item game pada pesanan, `tenant_id`, dan `game_key_id`. |
| 12 | `payments` | Tabel | Menyimpan metode, channel, status, dan konfirmasi pembayaran order game key. |
| 13 | `wishlists` | Tabel | Menyimpan daftar game favorit customer. |
| 14 | `reviews` | Tabel | Menyimpan ulasan terverifikasi customer setelah pembelian. |
| 15 | `notifications` | Tabel | Menyimpan notifikasi aktivitas untuk customer, admin toko, dan superadmin. |
| 16 | `activity_logs` | Tabel | Menyimpan audit trail aktivitas keamanan, transaksi, backup, dan restore. |
| 17 | `topup_games` | Tabel | Menyimpan katalog game yang mendukung layanan Top Up (MLBB, Free Fire, Genshin, dll.). |
| 18 | `topup_packages` | Tabel | Menyimpan paket nominal, harga, dan diskon Top Up milik masing-masing toko. |
| 19 | `topup_orders` | Tabel | Menyimpan transaksi pesanan Top Up Game (ID akun, server/zone, status, dan referensi kirim). |
| 20 | `v_public_game_catalog` | View | Menampilkan daftar katalog game aktif beserta toko, kategori, dan harga final setelah diskon. |
| 21 | `v_store_sales_summary` | View | Menampilkan ringkasan total game, jumlah order lunas, dan omzet per toko. |

## 4. Alur Transaksi & Locking

1. Customer memilih game (`games`) atau paket Top Up (`topup_packages`).
2. Untuk Game Key: item masuk ke `carts` dan `cart_items`, lalu saat checkout sistem menjalankan transaksi ACID (`beginTransaction()`), mengunci `game_keys` dengan `FOR UPDATE`, dan mengubah status key menjadi `RESERVED`.
3. Pembayaran dicatat pada `payments` (atau `topup_orders` untuk Top Up) dengan tujuan rekening/e-wallet/QRIS dari `tenants`.
4. Admin toko memeriksa konfirmasi pembeli lalu menyetujui (`SUCCESS`/`COMPLETED`) atau menolak (`FAILED`).
5. Jika disetujui, `game_keys` berubah dari `RESERVED` menjadi `SOLD`; jika ditolak, `game_keys` dikembalikan menjadi `AVAILABLE`.

## 5. Aturan Keamanan, Multi-Tenant & Pemulihan

- Semua produk toko memiliki `tenant_id` (`games`, `topup_packages`, `order_items`, `topup_orders`).
- Admin toko memperoleh `tenant_id` dari relasi `tenant_users` berdasarkan JWT (`resolveTenant`), bukan dari parameter frontend.
- Backup dan pemulihan basis data dilakukan melalui `backend/services/backupService.js` (panel Superadmin `security-backup.html`) maupun CLI `npm run db:backup` & `npm run db:restore` dengan pencatatan audit di `activity_logs`.
