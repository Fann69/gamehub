CREATE TABLE IF NOT EXISTS topup_games (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  publisher VARCHAR(120),
  currency_name VARCHAR(80) NOT NULL,
  image VARCHAR(500),
  user_id_label VARCHAR(80) NOT NULL DEFAULT 'User ID',
  requires_server TINYINT(1) NOT NULL DEFAULT 0,
  server_label VARCHAR(80) NULL DEFAULT 'Zone / Server',
  server_options VARCHAR(255) NULL,
  instructions VARCHAR(500),
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_topup_games_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS topup_packages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT UNSIGNED NOT NULL,
  topup_game_id INT UNSIGNED NOT NULL,
  package_name VARCHAR(150) NOT NULL,
  nominal_amount INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  process_time VARCHAR(60) NOT NULL DEFAULT 'Instan (1-5 Menit)',
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_topup_packages_tenant_id (tenant_id),
  INDEX idx_topup_packages_game_id (topup_game_id),
  INDEX idx_topup_packages_status (status),
  CONSTRAINT chk_topup_packages_price CHECK (price >= 0),
  CONSTRAINT chk_topup_packages_discount CHECK (discount >= 0 AND discount <= 100),
  CONSTRAINT fk_topup_packages_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_topup_packages_game FOREIGN KEY (topup_game_id) REFERENCES topup_games (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS topup_orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  tenant_id INT UNSIGNED NOT NULL,
  topup_game_id INT UNSIGNED NOT NULL,
  topup_package_id INT UNSIGNED NOT NULL,
  package_name_snapshot VARCHAR(150) NOT NULL,
  game_user_id VARCHAR(120) NOT NULL,
  server_id VARCHAR(120) NULL,
  nickname_note VARCHAR(120) NULL,
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_method ENUM('BANK_TRANSFER', 'E_WALLET', 'QRIS') NOT NULL,
  payment_channel VARCHAR(40) NOT NULL DEFAULT 'QRIS',
  transaction_id VARCHAR(120) UNIQUE,
  customer_confirmed_at DATETIME NULL,
  paid_at DATETIME NULL,
  completed_at DATETIME NULL,
  delivery_ref VARCHAR(160) NULL,
  status ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  payment_status ENUM('UNPAID', 'PAID', 'FAILED') NOT NULL DEFAULT 'UNPAID',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_topup_orders_user_id (user_id),
  INDEX idx_topup_orders_tenant_id (tenant_id),
  INDEX idx_topup_orders_status_payment (status, payment_status),
  INDEX idx_topup_orders_created_at (created_at),
  CONSTRAINT chk_topup_orders_amount CHECK (amount >= 0),
  CONSTRAINT fk_topup_orders_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_topup_orders_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_topup_orders_game FOREIGN KEY (topup_game_id) REFERENCES topup_games (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_topup_orders_package FOREIGN KEY (topup_package_id) REFERENCES topup_packages (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO topup_games (id, name, slug, publisher, currency_name, image, user_id_label, requires_server, server_label, server_options, instructions, status) VALUES
  (1, 'Mobile Legends: Bang Bang', 'mobile-legends', 'Moonton', 'Diamonds', '/assets/images/topup/mobile-legends.jpg', 'User ID', 1, 'Zone ID', NULL, 'Buka profil MLBB di pojok kiri atas layar. Masukkan User ID dan Zone ID (angka di dalam kurung).', 'ACTIVE'),
  (2, 'Garena Free Fire', 'free-fire', 'Garena', 'Diamonds', '/assets/images/topup/free-fire.jpg', 'Player ID', 0, NULL, NULL, 'Klik avatar profil di pojok kiri atas lobi Free Fire untuk menyalin Player ID Anda.', 'ACTIVE'),
  (3, 'Genshin Impact', 'genshin-impact', 'HoYoverse', 'Genesis Crystals', '/assets/images/topup/genshin-impact.jpg', 'UID', 1, 'Server', 'Asia,America,Europe,TW/HK/MO', 'Temukan UID 9-digit di pojok kanan bawah layar game atau di menu Paimon.', 'ACTIVE'),
  (4, 'Valorant', 'valorant', 'Riot Games', 'Valorant Points', '/assets/images/topup/valorant.svg', 'Riot ID (Nama#Tag)', 0, NULL, NULL, 'Arahkan kursor ke kartu profil Valorant Anda, lalu salin Riot ID lengkap beserta #TAG.', 'ACTIVE'),
  (5, 'PUBG Mobile', 'pubg-mobile', 'Tencent Games', 'UC', '/assets/images/topup/pubg-mobile.jpg', 'Player ID', 0, NULL, NULL, 'Buka menu Profil di pojok kanan atas lobi PUBG Mobile untuk melihat Character ID.', 'ACTIVE'),
  (6, 'Roblox', 'roblox', 'Roblox Corporation', 'Robux', '/assets/images/topup/roblox.jpg', 'Username Roblox', 0, NULL, NULL, 'Masukkan Username Roblox Anda (bukan Display Name) agar pengiriman Robux tepat sasaran.', 'ACTIVE'),
  (7, 'Honkai: Star Rail', 'honkai-star-rail', 'HoYoverse', 'Oneiric Shards', '/assets/images/topup/honkai-star-rail.jpg', 'UID', 1, 'Server', 'Asia,America,Europe,TW/HK/MO', 'Salin UID dari menu Phone (pojok kiri atas) dan pilih server akun Anda.', 'ACTIVE'),
  (8, 'Steam Wallet IDR', 'steam-wallet-idr', 'Valve', 'Saldo Wallet', '/assets/images/topup/steam-wallet-idr.jpg', 'Email / Steam ID', 0, NULL, NULL, 'Masukkan Email aktif atau Steam ID untuk pengiriman kode voucher Steam Wallet IDR.', 'ACTIVE'),
  (9, 'Honor of Kings', 'honor-of-kings', 'Level Infinite', 'Tokens', '/assets/images/topup/honor-of-kings.jpg', 'Player ID', 0, NULL, NULL, 'Buka profil Honor of Kings lalu salin Player ID (UID) akun Anda.', 'ACTIVE'),
  (10, 'CoD Mobile Garena', 'cod-mobile', 'Garena', 'CP', '/assets/images/topup/cod-mobile.jpg', 'OpenID / Player ID', 0, NULL, NULL, 'Masuk ke Pengaturan > Legal dan Privasi di dalam game untuk menyalin OpenID Anda.', 'ACTIVE');

INSERT IGNORE INTO topup_packages (id, tenant_id, topup_game_id, package_name, nominal_amount, price, discount, process_time, status) VALUES
  (1, 1, 1, '86 Diamonds (78 + 8 Bonus)', 86, 22000.00, 5.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (2, 1, 1, '172 Diamonds (156 + 16 Bonus)', 172, 43000.00, 5.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (3, 1, 1, '257 Diamonds (234 + 23 Bonus)', 257, 64000.00, 0.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (4, 2, 1, 'Weekly Diamond Pass', 1, 28500.00, 8.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (5, 3, 1, '706 Diamonds (625 + 81 Bonus)', 706, 172000.00, 10.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (6, 1, 2, '140 Diamonds', 140, 20000.00, 5.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (7, 2, 2, '355 Diamonds', 355, 49000.00, 6.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (8, 3, 2, '720 Diamonds', 720, 98000.00, 8.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (9, 2, 3, 'Blessing of the Welkin Moon', 1, 75000.00, 12.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (10, 2, 3, '300 + 30 Genesis Crystals', 330, 79000.00, 5.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (11, 1, 3, '980 + 110 Genesis Crystals', 1090, 249000.00, 8.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (12, 2, 4, '475 Valorant Points', 475, 56000.00, 4.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (13, 3, 4, '1000 Valorant Points', 1000, 112000.00, 5.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (14, 1, 5, '60 UC', 60, 15000.00, 0.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (15, 3, 5, '325 UC (300 + 25)', 325, 76000.00, 7.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (16, 1, 6, '400 Robux', 400, 74000.00, 5.00, 'Instan (3-10 Menit)', 'ACTIVE'),
  (17, 2, 6, '800 Robux', 800, 145000.00, 8.00, 'Instan (3-10 Menit)', 'ACTIVE'),
  (18, 2, 7, 'Express Supply Pass', 1, 75000.00, 10.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (19, 3, 7, '330 Oneiric Shards', 330, 79000.00, 5.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (20, 1, 8, 'Steam Wallet Rp 60.000', 60000, 62000.00, 0.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (21, 2, 8, 'Steam Wallet Rp 120.000', 120000, 122000.00, 2.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (22, 1, 9, '80 Tokens', 80, 15000.00, 5.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (23, 3, 9, '240 Tokens', 240, 44000.00, 6.00, 'Instan (1-5 Menit)', 'ACTIVE'),
  (24, 2, 10, '31 CP + 1 Bonus', 32, 5000.00, 0.00, 'Instan (1-3 Menit)', 'ACTIVE'),
  (25, 1, 10, '128 CP + 10 Bonus', 138, 20000.00, 5.00, 'Instan (1-3 Menit)', 'ACTIVE');

INSERT IGNORE INTO topup_orders (id, order_number, user_id, tenant_id, topup_game_id, topup_package_id, package_name_snapshot, game_user_id, server_id, nickname_note, amount, payment_method, payment_channel, transaction_id, customer_confirmed_at, paid_at, completed_at, delivery_ref, status, payment_status) VALUES
  (1, 'TOP-20260914-000001', 4, 1, 1, 1, '86 Diamonds (78 + 8 Bonus)', '123456789', '2641', 'PlayerSatu', 20900.00, 'QRIS', 'QRIS', 'TPAY-20260914-000001', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'TOPUP-REF-000001', 'COMPLETED', 'PAID');
