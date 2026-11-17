-- E-mail (SMTP configurable), pages de contenu (À propos, Contact), FAQ, messages du formulaire de contact
CREATE TABLE IF NOT EXISTS mail_config (
  id         TINYINT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mail_logs (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  recipient  VARCHAR(190) NOT NULL,
  subject    VARCHAR(190) NOT NULL,
  type       VARCHAR(30)  NOT NULL DEFAULT 'generic',
  status     ENUM('sent','failed') NOT NULL,
  error      VARCHAR(300) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_mail_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cms_pages (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug         VARCHAR(60) NOT NULL,
  title_fr     VARCHAR(190) NOT NULL DEFAULT '', title_en VARCHAR(190) NOT NULL DEFAULT '', title_ar VARCHAR(190) NOT NULL DEFAULT '',
  body_fr      TEXT NULL, body_en TEXT NULL, body_ar TEXT NULL,
  image        VARCHAR(255) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cms_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  question_fr VARCHAR(300) NOT NULL DEFAULT '', question_en VARCHAR(300) NOT NULL DEFAULT '', question_ar VARCHAR(300) NOT NULL DEFAULT '',
  answer_fr   TEXT NULL, answer_en TEXT NULL, answer_ar TEXT NULL,
  sort_order  INT NOT NULL DEFAULT 99,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(190) NOT NULL,
  phone      VARCHAR(30)  NULL,
  subject    VARCHAR(190) NOT NULL,
  message    TEXT NOT NULL,
  status     ENUM('new','read') NOT NULL DEFAULT 'new',
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_msg_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
