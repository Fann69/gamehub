USE game_marketplace;

CREATE TABLE IF NOT EXISTS wishlists (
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