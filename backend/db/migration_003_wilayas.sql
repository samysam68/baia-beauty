-- Livraison par wilaya : tarif à domicile / au bureau (stop desk)
CREATE TABLE IF NOT EXISTS shipping_rates (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  country   CHAR(2)      NOT NULL,
  region    VARCHAR(100) NOT NULL COMMENT 'wilaya / gouvernorat',
  home_fee  DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'livraison à domicile',
  desk_fee  DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'livraison au bureau (stop desk)',
  days_min  TINYINT UNSIGNED NOT NULL DEFAULT 2,
  days_max  TINYINT UNSIGNED NOT NULL DEFAULT 4,
  is_active TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rate_region (country, region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders ADD COLUMN delivery_type ENUM('home','desk') NOT NULL DEFAULT 'home' AFTER region;
