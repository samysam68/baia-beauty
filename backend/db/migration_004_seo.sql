-- Configuration SEO (une seule ligne JSON, modifiable par le superadmin)
CREATE TABLE IF NOT EXISTS seo_config (
  id         TINYINT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
