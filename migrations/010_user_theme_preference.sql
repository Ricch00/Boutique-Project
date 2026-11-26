ALTER TABLE users
  ADD COLUMN IF NOT EXISTS theme VARCHAR(24) NOT NULL DEFAULT 'emerald'
    CHECK (theme IN ('emerald', 'ocean', 'orchid', 'terracotta'));
