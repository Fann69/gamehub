USE game_marketplace;

ALTER TABLE games
  MODIFY COLUMN status ENUM('ACTIVE', 'INACTIVE', 'DRAFT') NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE games
  ADD INDEX idx_games_status (status);