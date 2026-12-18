USE game_marketplace;

ALTER TABLE categories
  ADD COLUMN status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE'
  AFTER description;

INSERT IGNORE INTO categories (name, slug, description, status) VALUES
  ('Racing', 'racing', 'Game balap dan kompetisi kecepatan.', 'ACTIVE'),
  ('FPS', 'fps', 'Game first-person shooter.', 'ACTIVE'),
  ('Open World', 'open-world', 'Game dengan dunia terbuka untuk dijelajahi.', 'ACTIVE');