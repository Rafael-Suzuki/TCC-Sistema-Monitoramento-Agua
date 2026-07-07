-- Add active/inactive support to users.
-- Safe to run more than once.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);

COMMENT ON COLUMN users.is_active IS 'Indica se o usuario esta ativo no sistema';
