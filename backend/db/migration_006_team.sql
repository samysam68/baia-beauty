-- Page « Notre équipe » : membres gérés depuis le back-office (admin / superadmin)
CREATE TABLE IF NOT EXISTS team_members (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(150) NOT NULL,
  role_fr    VARCHAR(190) NOT NULL DEFAULT '', role_en VARCHAR(190) NOT NULL DEFAULT '', role_ar VARCHAR(190) NOT NULL DEFAULT '',
  bio_fr     TEXT NULL, bio_en TEXT NULL, bio_ar TEXT NULL,
  image      VARCHAR(255) NULL,
  sort_order INT NOT NULL DEFAULT 99,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_team_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
