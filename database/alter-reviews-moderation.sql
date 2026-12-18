USE game_marketplace;

-- Run this check first. Resolve any returned duplicate user/game pairs before continuing.
SELECT user_id, game_id, COUNT(*) AS duplicate_count
FROM reviews
GROUP BY user_id, game_id
HAVING COUNT(*) > 1;

ALTER TABLE reviews
  ADD COLUMN status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING' AFTER comment;

ALTER TABLE reviews
  ADD UNIQUE KEY uq_reviews_user_game (user_id, game_id),
  ADD INDEX idx_reviews_status (status);

-- Keep uq_reviews_user_game_order while order_id foreign-key metadata depends on it.