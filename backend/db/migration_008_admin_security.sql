-- Sécurité du back-office : verrouillage de compte + double authentification TOTP + codes de secours
ALTER TABLE users
  ADD COLUMN failed_logins  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN locked_until   DATETIME NULL,
  ADD COLUMN totp_secret    VARCHAR(255) NULL,
  ADD COLUMN totp_enabled   TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN totp_last      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN totp_recovery  TEXT NULL,
  ADD COLUMN pw_changed_at  DATETIME NULL;
