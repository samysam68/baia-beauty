-- Actualité des marques (accueil) : cartes visuel + marque + texte, gérées dans Back-office > Actualité des marques.
CREATE TABLE IF NOT EXISTS brand_news (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id   INT UNSIGNED NULL,
  image      VARCHAR(255) NOT NULL,
  logo       VARCHAR(255) NULL,
  title_fr   VARCHAR(150) NOT NULL,
  title_en   VARCHAR(150) NOT NULL DEFAULT '',
  title_ar   VARCHAR(150) NOT NULL DEFAULT '',
  text_fr    VARCHAR(500) NOT NULL DEFAULT '',
  text_en    VARCHAR(500) NOT NULL DEFAULT '',
  text_ar    VARCHAR(500) NOT NULL DEFAULT '',
  link       VARCHAR(255) NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_brand_news_brand (brand_id),
  CONSTRAINT fk_brand_news_brand FOREIGN KEY (brand_id) REFERENCES brands (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
