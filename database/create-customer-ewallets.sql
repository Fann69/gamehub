CREATE TABLE IF NOT EXISTS customer_ewallets (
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
