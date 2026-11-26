ALTER TABLE users
  ADD COLUMN IF NOT EXISTS layout VARCHAR(24) NOT NULL DEFAULT 'classic';

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_layout_check;

ALTER TABLE users
  ADD CONSTRAINT users_layout_check
  CHECK (layout IN ('classic', 'compact', 'wide', 'topnav'));
