-- Migration 002 : avis clients, vidéos, analyse des recherches, SMS / OTP, SEO.
-- (déjà inclus à la fin de schema.sql pour une installation neuve)
SET NAMES utf8mb4;

ALTER TABLE reviews ADD COLUMN verified TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'achat vérifié' AFTER lang;
ALTER TABLE reviews ADD COLUMN title VARCHAR(120) NULL AFTER rating;

ALTER TABLE products   ADD COLUMN video VARCHAR(255) NULL AFTER how_to_ar;
ALTER TABLE hero_slides ADD COLUMN video VARCHAR(255) NULL AFTER image;

ALTER TABLE sms_logs ADD COLUMN error VARCHAR(255) NULL AFTER status;

-- Recherches saisies par les visiteurs (analyse : mots-clés populaires, recherches sans résultat)
CREATE TABLE IF NOT EXISTS search_logs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  query         VARCHAR(120) NOT NULL,
  results_count INT UNSIGNED NOT NULL DEFAULT 0,
  session_id    BIGINT UNSIGNED NULL,
  lang          CHAR(2) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_search_created (created_at),
  KEY idx_search_query (query, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Codes de vérification par SMS (OTP) — le code n'est jamais stocké en clair
CREATE TABLE IF NOT EXISTS otp_codes (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  phone       VARCHAR(30) NOT NULL,
  code_hash   VARCHAR(255) NOT NULL,
  attempts    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at  DATETIME NOT NULL,
  verified_at DATETIME NULL,
  token       CHAR(32) NULL COMMENT 'jeton remis après vérification, à présenter à la commande',
  ip_address  VARCHAR(45) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_otp_phone (phone, created_at),
  UNIQUE KEY uq_otp_token (token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
