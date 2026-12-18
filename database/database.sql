CREATE DATABASE IF NOT EXISTS game_marketplace
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE game_marketplace;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP VIEW IF EXISTS v_store_sales_summary;
DROP VIEW IF EXISTS v_public_game_catalog;
DROP TABLE IF EXISTS customer_ewallets;
DROP TABLE IF EXISTS topup_orders;
DROP TABLE IF EXISTS topup_packages;
DROP TABLE IF EXISTS topup_games;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS wishlists;
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS carts;
DROP TABLE IF EXISTS game_keys;
DROP TABLE IF EXISTS games;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS tenant_users;
DROP TABLE IF EXISTS tenants;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('SUPERADMIN', 'STORE_ADMIN', 'CUSTOMER') NOT NULL DEFAULT 'CUSTOMER',
  phone VARCHAR(30),
  profile_image VARCHAR(255),
  status ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE customer_ewallets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  provider ENUM('DANA', 'OVO', 'GOPAY', 'SHOPEEPAY', 'LINKAJA') NOT NULL,
  account_number VARCHAR(30) NOT NULL,
  account_name VARCHAR(120) NULL,
  status ENUM('CONNECTED') NOT NULL DEFAULT 'CONNECTED',
  connected_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customer_ewallets_user_provider (user_id, provider),
  INDEX idx_customer_ewallets_user_id (user_id),
  CONSTRAINT fk_customer_ewallets_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  reference_type VARCHAR(40),
  reference_id INT UNSIGNED,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notifications_event (user_id, type, reference_type, reference_id),
  INDEX idx_notifications_user_id (user_id),
  INDEX idx_notifications_is_read (is_read),
  INDEX idx_notifications_created_at (created_at),
  INDEX idx_notifications_type (type),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE activity_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(40),
  entity_id INT UNSIGNED,
  description VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_activity_logs_user_id (user_id),
  INDEX idx_activity_logs_created_at (created_at),
  INDEX idx_activity_logs_action (action),
  CONSTRAINT fk_activity_logs_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE tenants (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  store_name VARCHAR(150) NOT NULL,
  store_slug VARCHAR(160) NOT NULL UNIQUE,
  description TEXT,
  logo VARCHAR(255),
  phone VARCHAR(30),
  email VARCHAR(191),
  address TEXT,
  bank_name VARCHAR(40),
  bank_account VARCHAR(60),
  bank_account_name VARCHAR(150),
  ewallet_name VARCHAR(40),
  ewallet_account VARCHAR(60),
  qris_image VARCHAR(255),
  status ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tenants_store_slug (store_slug)
) ENGINE=InnoDB;

CREATE TABLE tenant_users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenant_users_tenant_user (tenant_id, user_id),
  INDEX idx_tenant_users_tenant_id (tenant_id),
  INDEX idx_tenant_users_user_id (user_id),
  CONSTRAINT fk_tenant_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_tenant_users_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  status ENUM('ACTIVE', 'INACTIVE', 'DRAFT') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE games (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL,
  description TEXT,
  developer VARCHAR(150),
  publisher VARCHAR(150),
  platform VARCHAR(100),
  release_date DATE,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  image VARCHAR(255),
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_games_tenant_id (tenant_id),
  INDEX idx_games_category_id (category_id),
  INDEX idx_games_slug (slug),
  INDEX idx_games_status (status),
  CONSTRAINT chk_games_price CHECK (price >= 0),
  CONSTRAINT chk_games_discount CHECK (discount >= 0 AND discount <= 100),
  CONSTRAINT fk_games_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_games_category FOREIGN KEY (category_id) REFERENCES categories (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE wishlists (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  game_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wishlists_user_game (user_id, game_id),
  INDEX idx_wishlists_user_id (user_id),
  INDEX idx_wishlists_game_id (game_id),
  CONSTRAINT fk_wishlists_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_wishlists_game FOREIGN KEY (game_id) REFERENCES games (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE game_keys (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  game_id INT UNSIGNED NOT NULL,
  license_key VARCHAR(255) NOT NULL UNIQUE,
  status ENUM('AVAILABLE', 'SOLD', 'RESERVED') NOT NULL DEFAULT 'AVAILABLE',
  sold_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_game_keys_game_id (game_id),
  INDEX idx_game_keys_status (status),
  CONSTRAINT fk_game_keys_game FOREIGN KEY (game_id) REFERENCES games (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE carts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE cart_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cart_id INT UNSIGNED NOT NULL,
  game_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cart_items_cart_game (cart_id, game_id),
  CONSTRAINT chk_cart_items_quantity CHECK (quantity > 0),
  CONSTRAINT chk_cart_items_price CHECK (price >= 0),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_cart_items_game FOREIGN KEY (game_id) REFERENCES games (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  status ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  payment_status ENUM('UNPAID', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'UNPAID',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_user_id (user_id),
  INDEX idx_orders_order_number (order_number),
  INDEX idx_orders_created_at (created_at),
  INDEX idx_orders_status_payment (status, payment_status),
  CONSTRAINT chk_orders_total_amount CHECK (total_amount >= 0),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  tenant_id INT UNSIGNED NOT NULL,
  game_id INT UNSIGNED NOT NULL,
  game_key_id INT UNSIGNED,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_order_items_tenant_id (tenant_id),
  INDEX idx_order_items_game_id (game_id),
  INDEX idx_order_items_order_id (order_id),
  CONSTRAINT chk_order_items_quantity CHECK (quantity > 0),
  CONSTRAINT chk_order_items_price CHECK (price >= 0),
  CONSTRAINT chk_order_items_subtotal CHECK (subtotal >= 0),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_game FOREIGN KEY (game_id) REFERENCES games (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_game_key FOREIGN KEY (game_key_id) REFERENCES game_keys (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  payment_method ENUM('BANK_TRANSFER', 'E_WALLET', 'QRIS', 'CASH') NOT NULL,
  payment_channel VARCHAR(40) NOT NULL DEFAULT 'QRIS',
  customer_confirmed_at DATETIME NULL,
  transaction_id VARCHAR(120) UNIQUE,
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  status ENUM('PENDING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'PENDING',
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_payments_status (status),
  INDEX idx_payments_paid_at (paid_at),
  CONSTRAINT chk_payments_amount CHECK (amount >= 0),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  game_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  comment TEXT,
  status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reviews_user_game (user_id, game_id),
  INDEX idx_reviews_status (status),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_game FOREIGN KEY (game_id) REFERENCES games (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_order FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE topup_games (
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

CREATE TABLE topup_packages (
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

CREATE TABLE topup_orders (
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

INSERT INTO users (id, name, email, password, role, phone) VALUES
  (1, 'Superadmin GameHub', 'superadmin@gamehub.local', '$2b$10$3vYmfrouHQwasCDRVWMtFeGozWrZ1YaVUlCe6Hd9mGfF3YteCy0iy', 'SUPERADMIN', '081100000001'),
  (2, 'Admin Nusantara Games', 'admin.nusantara@gamehub.local', '$2b$10$3vYmfrouHQwasCDRVWMtFeGozWrZ1YaVUlCe6Hd9mGfF3YteCy0iy', 'STORE_ADMIN', '081100000002'),
  (3, 'Admin Digital Game Store', 'admin.digital@gamehub.local', '$2b$10$3vYmfrouHQwasCDRVWMtFeGozWrZ1YaVUlCe6Hd9mGfF3YteCy0iy', 'STORE_ADMIN', '081100000003'),
  (4, 'Customer GameHub', 'customer@gamehub.local', '$2b$10$3vYmfrouHQwasCDRVWMtFeGozWrZ1YaVUlCe6Hd9mGfF3YteCy0iy', 'CUSTOMER', '081100000004'),
  (5, 'Admin Lampung Game Shop', 'admin.lampung@gamehub.local', '$2b$10$3vYmfrouHQwasCDRVWMtFeGozWrZ1YaVUlCe6Hd9mGfF3YteCy0iy', 'STORE_ADMIN', '081100000005');

INSERT INTO tenants (id, store_name, store_slug, description, phone, email, address) VALUES
  (1, 'Nusantara Games', 'nusantara-games', 'Game digital pilihan dari Nusantara Games.', '081200000001', 'hello@nusantaragames.local', 'Jakarta, Indonesia'),
  (2, 'Digital Game Store', 'digital-game-store', 'Koleksi game PC dan konsol digital.', '081200000002', 'hello@digitalgamestore.local', 'Bandung, Indonesia'),
  (3, 'Lampung Game Shop', 'lampung-game-shop', 'Marketplace game digital dari Lampung.', '081200000003', 'hello@lampunggameshop.local', 'Bandar Lampung, Indonesia');

INSERT INTO tenant_users (tenant_id, user_id) VALUES
  (1, 2),
  (2, 3),
  (3, 5);

INSERT INTO categories (id, name, slug, description, status) VALUES
  (1, 'Action', 'action', 'Game dengan fokus aksi dan tantangan cepat.', 'ACTIVE'),
  (2, 'Adventure', 'adventure', 'Game eksplorasi dan petualangan.', 'ACTIVE'),
  (3, 'RPG', 'rpg', 'Game role-playing dengan perkembangan karakter.', 'ACTIVE'),
  (4, 'Sports', 'sports', 'Game olahraga kompetitif.', 'ACTIVE'),
  (5, 'Simulation', 'simulation', 'Game simulasi kehidupan dan aktivitas.', 'ACTIVE'),
  (6, 'Strategy', 'strategy', 'Game strategi dan perencanaan.', 'ACTIVE'),
  (7, 'Horror', 'horror', 'Game horor dan survival.', 'ACTIVE'),
  (8, 'Racing', 'racing', 'Game balap dan kompetisi kecepatan.', 'ACTIVE'),
  (9, 'FPS', 'fps', 'Game first-person shooter.', 'ACTIVE'),
  (10, 'Open World', 'open-world', 'Game dengan dunia terbuka untuk dijelajahi.', 'ACTIVE');

INSERT INTO games (id, tenant_id, category_id, name, slug, description, developer, publisher, platform, release_date, price, discount, stock) VALUES
  (1, 1, 1, 'Minecraft', 'minecraft', 'Bangun, jelajahi, dan bertahan hidup dalam dunia berbentuk blok.', 'Mojang Studios', 'Xbox Game Studios', 'PC', '2011-11-18', 249000.00, 10.00, 3),
  (2, 1, 3, 'The Witcher 3: Wild Hunt', 'the-witcher-3-wild-hunt', 'RPG open world dengan kisah Geralt of Rivia.', 'CD Projekt Red', 'CD Projekt', 'PC, Console', '2015-05-19', 299000.00, 0.00, 3),
  (3, 1, 6, 'Civilization VI', 'civilization-vi', 'Bangun peradaban dan pimpin bangsa menuju kemenangan.', 'Firaxis Games', '2K', 'PC, Console', '2016-10-21', 199000.00, 5.00, 3),
  (4, 2, 2, 'Cyberpunk 2077', 'cyberpunk-2077', 'RPG aksi open world di Night City yang futuristis.', 'CD Projekt Red', 'CD Projekt', 'PC, Console', '2020-12-10', 179000.00, 0.00, 3),
  (5, 2, 4, 'EA Sports FC 25', 'ea-sports-fc-25', 'Rasakan pengalaman sepak bola dengan klub dan pemain favorit.', 'EA Canada', 'Electronic Arts', 'PC, Console', '2024-09-27', 499000.00, 15.00, 3),
  (6, 2, 7, 'Resident Evil 4', 'resident-evil-4', 'Survival horror klasik dengan aksi dan ketegangan modern.', 'Capcom', 'Capcom', 'PC, Console', '2023-03-24', 229000.00, 0.00, 3),
  (7, 3, 5, 'Cities: Skylines', 'cities-skylines', 'Rancang dan kelola kota impianmu dari awal.', 'Colossal Order', 'Paradox Interactive', 'PC', '2015-03-10', 159000.00, 0.00, 3),
  (8, 3, 1, 'God of War Ragnarok', 'god-of-war-ragnarok', 'Ikuti perjalanan Kratos dan Atreus menghadapi Ragnarok.', 'Santa Monica Studio', 'Sony Interactive Entertainment', 'PC, Console', '2022-11-09', 269000.00, 10.00, 3),
  (9, 3, 2, 'Sea of Thieves', 'sea-of-thieves', 'Berlayar, bertarung, dan mencari harta bersama kru pilihanmu.', 'Rare', 'Xbox Game Studios', 'PC, Console', '2018-03-20', 319000.00, 0.00, 3);

INSERT INTO game_keys (game_id, license_key) VALUES
  (1, 'DUMMY-SHADOW-STRIKE-001'), (1, 'DUMMY-SHADOW-STRIKE-002'), (1, 'DUMMY-SHADOW-STRIKE-003'),
  (2, 'DUMMY-ARCHIPELAGO-QUEST-001'), (2, 'DUMMY-ARCHIPELAGO-QUEST-002'), (2, 'DUMMY-ARCHIPELAGO-QUEST-003'),
  (3, 'DUMMY-KINGDOM-TACTICS-001'), (3, 'DUMMY-KINGDOM-TACTICS-002'), (3, 'DUMMY-KINGDOM-TACTICS-003'),
  (4, 'DUMMY-NEON-RUNNER-001'), (4, 'DUMMY-NEON-RUNNER-002'), (4, 'DUMMY-NEON-RUNNER-003'),
  (5, 'DUMMY-PRO-LEAGUE-2026-001'), (5, 'DUMMY-PRO-LEAGUE-2026-002'), (5, 'DUMMY-PRO-LEAGUE-2026-003'),
  (6, 'DUMMY-LAST-CABIN-001'), (6, 'DUMMY-LAST-CABIN-002'), (6, 'DUMMY-LAST-CABIN-003'),
  (7, 'DUMMY-CITY-BUILDER-001'), (7, 'DUMMY-CITY-BUILDER-002'), (7, 'DUMMY-CITY-BUILDER-003'),
  (8, 'DUMMY-VOLCANO-WARRIOR-001'), (8, 'DUMMY-VOLCANO-WARRIOR-002'), (8, 'DUMMY-VOLCANO-WARRIOR-003'),
  (9, 'DUMMY-WAYFINDER-ISLAND-001'), (9, 'DUMMY-WAYFINDER-ISLAND-002'), (9, 'DUMMY-WAYFINDER-ISLAND-003');

INSERT INTO carts (id, user_id) VALUES (1, 4);

INSERT INTO cart_items (cart_id, game_id, quantity, price) VALUES
  (1, 1, 1, 249000.00),
  (1, 5, 1, 499000.00);

INSERT INTO orders (id, order_number, user_id, total_amount, status, payment_status) VALUES
  (1, 'GH-20260914-0001', 4, 748000.00, 'COMPLETED', 'PAID');

INSERT INTO order_items (order_id, tenant_id, game_id, game_key_id, quantity, price, subtotal) VALUES
  (1, 1, 1, 1, 1, 249000.00, 249000.00),
  (1, 2, 5, 13, 1, 499000.00, 499000.00);

INSERT INTO payments (order_id, payment_method, transaction_id, amount, status, paid_at) VALUES
  (1, 'QRIS', 'DUMMY-TRX-0001', 748000.00, 'SUCCESS', CURRENT_TIMESTAMP);

INSERT INTO reviews (user_id, game_id, order_id, rating, comment) VALUES
  (4, 1, 1, 5, 'Gameplay seru dan proses aktivasi mudah.');

INSERT INTO topup_games (id, name, slug, publisher, currency_name, image, user_id_label, requires_server, server_label, server_options, instructions, status) VALUES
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

INSERT INTO topup_packages (id, tenant_id, topup_game_id, package_name, nominal_amount, price, discount, process_time, status) VALUES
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

INSERT INTO topup_orders (id, order_number, user_id, tenant_id, topup_game_id, topup_package_id, package_name_snapshot, game_user_id, server_id, nickname_note, amount, payment_method, payment_channel, transaction_id, customer_confirmed_at, paid_at, completed_at, delivery_ref, status, payment_status) VALUES
  (1, 'TOP-20260914-000001', 4, 1, 1, 1, '86 Diamonds (78 + 8 Bonus)', '123456789', '2641', 'PlayerSatu', 20900.00, 'QRIS', 'QRIS', 'TPAY-20260914-000001', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'TOPUP-REF-000001', 'COMPLETED', 'PAID');

CREATE OR REPLACE VIEW v_public_game_catalog AS
SELECT g.id, g.tenant_id, t.store_name, g.category_id, c.name AS category_name,
       g.name, g.slug, g.platform, g.price, g.discount,
       ROUND(g.price * (1 - g.discount / 100), 2) AS final_price,
       g.stock, g.status
FROM games g
INNER JOIN tenants t ON t.id = g.tenant_id
INNER JOIN categories c ON c.id = g.category_id
WHERE g.status = 'ACTIVE' AND t.status = 'ACTIVE' AND c.status = 'ACTIVE';

CREATE OR REPLACE VIEW v_store_sales_summary AS
SELECT t.id AS tenant_id, t.store_name, t.status,
       COUNT(DISTINCT g.id) AS total_games,
       COUNT(DISTINCT CASE WHEN o.payment_status = 'PAID' AND o.status <> 'CANCELLED' THEN o.id END) AS paid_game_orders,
       COALESCE(SUM(CASE WHEN o.payment_status = 'PAID' AND o.status <> 'CANCELLED' THEN oi.subtotal ELSE 0 END), 0) AS game_revenue
FROM tenants t
LEFT JOIN games g ON g.tenant_id = t.id
LEFT JOIN order_items oi ON oi.tenant_id = t.id
LEFT JOIN orders o ON o.id = oi.order_id
GROUP BY t.id, t.store_name, t.status;

-- Query testing database dan relasi multi-tenant.
SELECT * FROM tenants;

SELECT * FROM games;

SELECT * FROM games WHERE tenant_id = 1;

SELECT * FROM games WHERE tenant_id = 1;

SELECT * FROM games WHERE tenant_id = 2;

SELECT * FROM games WHERE tenant_id = 3;

SELECT tu.tenant_id, t.store_name, u.id AS user_id, u.name, u.email, u.role
FROM tenant_users tu
JOIN tenants t ON t.id = tu.tenant_id
JOIN users u ON u.id = tu.user_id
ORDER BY tu.tenant_id;

SELECT g.id, g.name AS game_name, t.store_name, c.name AS category
FROM games g
JOIN tenants t ON t.id = g.tenant_id
JOIN categories c ON c.id = g.category_id
ORDER BY t.id, g.id;

SELECT g.id, g.name, t.store_name,
       COUNT(CASE WHEN gk.status = 'AVAILABLE' THEN 1 END) AS available_keys
FROM games g
JOIN tenants t ON t.id = g.tenant_id
LEFT JOIN game_keys gk ON gk.game_id = g.id
GROUP BY g.id, g.name, t.store_name
ORDER BY g.id;
