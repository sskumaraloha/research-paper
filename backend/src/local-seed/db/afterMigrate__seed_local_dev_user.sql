-- =============================================================================================
-- LOCAL DEVELOPMENT SEED - NEVER FOR PRODUCTION (Step 2.5). See src/local-seed/README.md.
-- Flyway afterMigrate callback, used only by the `local` profile / `make migrate`.
-- Idempotent: inserts the dev user, or resets it to this known state on every migrate.
-- Password: local-dev-only-Passw0rd  (Argon2id, AUTH_DESIGN 0 params m=19456 t=2 p=1)
-- =============================================================================================

-- SAFETY STOP (Step 2.7): only the docker-compose database has local_dev.marker (created by
-- src/local-seed/compose-init). Anywhere else this statement fails ("Table ... doesn't exist"),
-- Flyway aborts the callback and nothing below runs - even if the seed location was configured
-- against a non-local database by mistake.
SELECT id FROM local_dev.marker WHERE id = 1;

INSERT INTO users (
  public_id, email, email_normalized, email_verified_at, password_hash, display_name,
  status, token_version, mfa_enabled, created_at, updated_at
) VALUES (
  UNHEX('019AD0A0000070008000000000000001'),         -- fixed UUIDv7 019ad0a0-0000-7000-8000-000000000001
  'dev-user@optionchain.test',
  'dev-user@optionchain.test',
  '2026-01-01 00:00:00.000000',                      -- verified (UTC)
  '$argon2id$v=19$m=19456,t=2,p=1$JjvD0QS+1mMQkWYkW3aYjQ$MT8dJ+6mQPMxxPtONIY9+LXU4FohLw7H20id6Ra/4to',
  'Local Dev User (SEED)',
  'ACTIVE',
  0,
  FALSE,
  '2026-01-01 00:00:00.000000',
  '2026-01-01 00:00:00.000000'
) AS seed
ON DUPLICATE KEY UPDATE
  email_verified_at = seed.email_verified_at,
  password_hash     = seed.password_hash,
  display_name      = seed.display_name,
  status            = seed.status,
  mfa_enabled       = seed.mfa_enabled;
