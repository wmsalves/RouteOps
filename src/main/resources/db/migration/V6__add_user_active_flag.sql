ALTER TABLE users ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX idx_users_created_at ON users (created_at DESC);
CREATE INDEX idx_users_role ON users (role);
