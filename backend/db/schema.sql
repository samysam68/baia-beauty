-- =====================================================================
--  BAIA — Base de données e-commerce (MySQL 8 / MariaDB 10.4+)
--  À importer dans phpMyAdmin :
--    1. Créer (ou choisir) la base de données, ex. « baia » (utf8mb4_unicode_ci)
--    2. Onglet « Importer » → choisir ce fichier → Exécuter
--
--  Contenu : structure complète (cahier des charges) + données de démonstration.
--  Comptes de démo (À CHANGER en production) :
--    superadmin@baia.local / Super@123    (rôle superadmin : tout)
--    admin@baia.local      / Admin@123    (rôle admin)
--    manager@baia.local    / Manager@123  (rôle manager : commandes + stock)
--    client@baia.local     / Client@123   (rôle client)
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- Nettoyage (permet de ré-importer le fichier)
DROP VIEW  IF EXISTS v_sales_by_day, v_top_sold, v_top_viewed, v_low_stock, v_sessions_by_day, v_funnel;
DROP TABLE IF EXISTS
  funnel_events, page_views, sessions, sms_logs, activity_log, campaigns, settings, social_posts, hero_slides, editorial_posts,
  newsletter_subscribers, order_status_history, order_items, orders, cart_items, carts, shipping_zones, promo_codes,
  samples, wishlists, reviews, product_sizes, product_shades, product_images, products, brand_news, brands, subcategories, categories,
  addresses, users;

-- =====================================================================
-- 1. UTILISATEURS & ADRESSES
-- =====================================================================
CREATE TABLE users (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(150)  NOT NULL,
  email            VARCHAR(190)  NOT NULL,
  password_hash    VARCHAR(255)  NOT NULL,
  phone            VARCHAR(30)   NULL,
  role             ENUM('customer','manager','admin','superadmin') NOT NULL DEFAULT 'customer',
  preferred_lang   ENUM('fr','en','ar') NOT NULL DEFAULT 'fr',
  country          CHAR(2)       NULL,
  newsletter_opt_in TINYINT(1)   NOT NULL DEFAULT 0,
  is_active        TINYINT(1)    NOT NULL DEFAULT 1,
  last_login_at    DATETIME      NULL,
  created_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE addresses (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  label      VARCHAR(60)  NULL,
  full_name  VARCHAR(150) NOT NULL,
  phone      VARCHAR(30)  NOT NULL,
  country    CHAR(2)      NOT NULL DEFAULT 'DZ',
  region     VARCHAR(100) NOT NULL,
  address    VARCHAR(500) NOT NULL,
  is_default TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_addresses_user (user_id),
  CONSTRAINT fk_addresses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 2. CATALOGUE : catégories, marques, produits
-- =====================================================================
CREATE TABLE categories (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  parent_id  INT UNSIGNED NULL,
  slug       VARCHAR(100) NOT NULL,
  name_fr    VARCHAR(150) NOT NULL,
  name_en    VARCHAR(150) NOT NULL,
  name_ar    VARCHAR(150) NOT NULL,
  image      VARCHAR(255) NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  KEY idx_categories_parent (parent_id),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subcategories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT UNSIGNED NOT NULL,
  slug        VARCHAR(100) NOT NULL,
  name_fr     VARCHAR(150) NOT NULL,
  name_en     VARCHAR(150) NOT NULL DEFAULT '',
  name_ar     VARCHAR(150) NOT NULL DEFAULT '',
  sort_order  INT          NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_subcategories_slug (slug),
  KEY idx_subcategories_category (category_id),
  CONSTRAINT fk_subcategories_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS site_content (
  id         TINYINT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  updated_at DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE brands (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug               VARCHAR(120) NOT NULL,
  name               VARCHAR(150) NOT NULL,
  image              VARCHAR(255) NULL,
  description_fr     TEXT NULL,
  description_en     TEXT NULL,
  description_ar     TEXT NULL,
  is_brand_of_month  TINYINT(1)   NOT NULL DEFAULT 0,
  is_active          TINYINT(1)   NOT NULL DEFAULT 1,
  created_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_brands_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id        INT UNSIGNED NOT NULL,
  category_id     INT UNSIGNED NOT NULL,
  subcategory_id  INT UNSIGNED NULL,
  group_code      VARCHAR(60)  NULL,
  variant_label   VARCHAR(80)  NULL,
  variant_color   CHAR(7)      NULL,
  sku             VARCHAR(60)  NOT NULL,
  slug            VARCHAR(190) NOT NULL,
  name            VARCHAR(190) NOT NULL,
  description_fr  TEXT NULL,
  description_en  TEXT NULL,
  description_ar  TEXT NULL,
  how_to_fr       TEXT NULL,
  how_to_en       TEXT NULL,
  how_to_ar       TEXT NULL,
  price           DECIMAL(10,2) NOT NULL,
  old_price       DECIMAL(10,2) NULL,
  stock           INT          NOT NULL DEFAULT 0,
  badge           ENUM('new','bestSeller','sale') NULL,
  is_new          TINYINT(1)   NOT NULL DEFAULT 0,
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  rating_avg      DECIMAL(2,1) NOT NULL DEFAULT 0.0,
  reviews_count   INT UNSIGNED NOT NULL DEFAULT 0,
  views_count     INT UNSIGNED NOT NULL DEFAULT 0,
  sold_count      INT UNSIGNED NOT NULL DEFAULT 0,
  meta_title      VARCHAR(190) NULL,
  meta_description VARCHAR(300) NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_sku  (sku),
  UNIQUE KEY uq_products_slug (slug),
  KEY idx_products_brand    (brand_id),
  KEY idx_products_category (category_id),
  KEY idx_products_subcategory (subcategory_id),
  KEY idx_products_group (group_code),
  KEY idx_products_active   (is_active, is_new),
  FULLTEXT KEY ft_products_name (name),
  CONSTRAINT fk_products_brand    FOREIGN KEY (brand_id)    REFERENCES brands (id),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id),
  CONSTRAINT fk_products_subcategory FOREIGN KEY (subcategory_id) REFERENCES subcategories (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE product_images (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id INT UNSIGNED NOT NULL,
  url        VARCHAR(255) NOT NULL,
  alt        VARCHAR(190) NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_main    TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_pimg_product (product_id),
  CONSTRAINT fk_pimg_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Teintes (shades) d'un produit
CREATE TABLE product_shades (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id INT UNSIGNED NOT NULL,
  name       VARCHAR(100) NOT NULL,
  color_hex  CHAR(7)      NOT NULL,
  stock      INT          NULL COMMENT 'NULL = utilise le stock du produit',
  sort_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_pshade_product (product_id),
  CONSTRAINT fk_pshade_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tailles / contenances avec prix différent
CREATE TABLE product_sizes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id INT UNSIGNED NOT NULL,
  label      VARCHAR(60)  NOT NULL,
  price      DECIMAL(10,2) NOT NULL,
  stock      INT          NULL COMMENT 'NULL = utilise le stock du produit',
  sort_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_psize_product (product_id),
  CONSTRAINT fk_psize_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reviews (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id  INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NULL,
  author_name VARCHAR(120) NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL,
  comment     TEXT NULL,
  lang        ENUM('fr','en','ar') NOT NULL DEFAULT 'fr',
  status      ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reviews_product (product_id, status),
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user    FOREIGN KEY (user_id)    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wishlists (
  user_id    INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_wish_user    FOREIGN KEY (user_id)    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_wish_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Échantillons offerts dans le panier
CREATE TABLE samples (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name      VARCHAR(150) NOT NULL,
  note      VARCHAR(150) NULL,
  image     VARCHAR(255) NULL,
  stock     INT          NOT NULL DEFAULT 0,
  is_active TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 3. PROMOTIONS & LIVRAISON
-- =====================================================================
CREATE TABLE promo_codes (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(40)  NOT NULL,
  type        ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  value       DECIMAL(10,2) NOT NULL,
  min_order   DECIMAL(10,2) NOT NULL DEFAULT 0,
  max_uses    INT UNSIGNED NULL,
  used_count  INT UNSIGNED NOT NULL DEFAULT 0,
  first_order_only TINYINT(1) NOT NULL DEFAULT 0,
  starts_at   DATETIME NULL,
  ends_at     DATETIME NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_promo_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Règles de livraison : gratuite / prix fixe / gratuite à partir d'un montant
CREATE TABLE shipping_zones (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  country         CHAR(2)      NOT NULL,
  region          VARCHAR(100) NULL COMMENT 'NULL = tout le pays',
  mode            ENUM('free','fixed','free_from') NOT NULL DEFAULT 'free_from',
  fee             DECIMAL(10,2) NOT NULL DEFAULT 0,
  free_threshold  DECIMAL(10,2) NULL,
  delivery_days_min TINYINT UNSIGNED NOT NULL DEFAULT 2,
  delivery_days_max TINYINT UNSIGNED NOT NULL DEFAULT 4,
  is_active       TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_ship_country (country, region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 4. PANIERS (suivi des paniers abandonnés) & COMMANDES
-- =====================================================================
CREATE TABLE carts (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NULL,
  session_key   VARCHAR(64)  NULL,
  promo_code_id INT UNSIGNED NULL,
  status        ENUM('active','converted','abandoned') NOT NULL DEFAULT 'active',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_carts_user (user_id),
  KEY idx_carts_session (session_key),
  CONSTRAINT fk_carts_user  FOREIGN KEY (user_id)       REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_carts_promo FOREIGN KEY (promo_code_id) REFERENCES promo_codes (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cart_items (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cart_id    INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  shade      VARCHAR(100) NULL,
  size       VARCHAR(60)  NULL,
  qty        INT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_citems_cart (cart_id),
  CONSTRAINT fk_citems_cart    FOREIGN KEY (cart_id)    REFERENCES carts (id) ON DELETE CASCADE,
  CONSTRAINT fk_citems_product FOREIGN KEY (product_id) REFERENCES products (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_number    VARCHAR(20)  NOT NULL,
  user_id         INT UNSIGNED NULL,
  session_key     VARCHAR(64)  NULL,
  customer_name   VARCHAR(150) NOT NULL,
  phone           VARCHAR(30)  NOT NULL,
  email           VARCHAR(190) NULL,
  country         CHAR(2)      NOT NULL DEFAULT 'DZ',
  region          VARCHAR(100) NOT NULL,
  address         VARCHAR(500) NOT NULL,
  notes           VARCHAR(500) NULL,
  subtotal        DECIMAL(10,2) NOT NULL,
  discount        DECIMAL(10,2) NOT NULL DEFAULT 0,
  shipping_fee    DECIMAL(10,2) NOT NULL DEFAULT 0,
  tax             DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'TVA incluse dans le total',
  total           DECIMAL(10,2) NOT NULL,
  currency        CHAR(3)      NOT NULL DEFAULT 'DZD',
  promo_code      VARCHAR(40)  NULL,
  sample_id       INT UNSIGNED NULL,
  sample_name     VARCHAR(150) NULL,
  public_token    CHAR(32) NOT NULL,
  payment_method  ENUM('cod','online') NOT NULL DEFAULT 'cod',
  payment_status  ENUM('unpaid','paid','refunded') NOT NULL DEFAULT 'unpaid',
  status          ENUM('pending','confirmed','shipped','delivered','cancelled','returned') NOT NULL DEFAULT 'pending',
  ip_address      VARCHAR(45)  NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_number (order_number),
  KEY idx_orders_user (user_id),
  KEY idx_orders_status (status),
  KEY idx_orders_created (created_at),
  CONSTRAINT fk_orders_user   FOREIGN KEY (user_id)   REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_sample FOREIGN KEY (sample_id) REFERENCES samples (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_items (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id     INT UNSIGNED NOT NULL,
  product_id   INT UNSIGNED NULL,
  product_name VARCHAR(190) NOT NULL COMMENT 'copie figée au moment de la commande',
  brand_name   VARCHAR(150) NULL,
  shade        VARCHAR(100) NULL,
  size         VARCHAR(60)  NULL,
  unit_price   DECIMAL(10,2) NOT NULL,
  qty          INT UNSIGNED NOT NULL DEFAULT 1,
  line_total   DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_oitems_order (order_id),
  KEY idx_oitems_product (product_id),
  CONSTRAINT fk_oitems_order   FOREIGN KEY (order_id)   REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_oitems_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_status_history (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   INT UNSIGNED NOT NULL,
  status     VARCHAR(20)  NOT NULL,
  note       VARCHAR(255) NULL,
  changed_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_osh_order (order_id),
  CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 5. MARKETING & CONTENU
-- =====================================================================
CREATE TABLE newsletter_subscribers (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email           VARCHAR(190) NOT NULL,
  source          ENUM('popup','footer','checkout','account','admin') NOT NULL DEFAULT 'popup',
  lang            ENUM('fr','en','ar') NOT NULL DEFAULT 'fr',
  promo_code_sent VARCHAR(40) NULL,
  subscribed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  unsubscribed_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE hero_slides (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  image      VARCHAR(255) NOT NULL,
  link       VARCHAR(255) NOT NULL,
  title_fr   VARCHAR(190) NOT NULL, title_en VARCHAR(190) NOT NULL, title_ar VARCHAR(190) NOT NULL,
  text_fr    VARCHAR(300) NULL,     text_en  VARCHAR(300) NULL,     text_ar  VARCHAR(300) NULL,
  cta_fr     VARCHAR(80)  NULL,     cta_en   VARCHAR(80)  NULL,     cta_ar   VARCHAR(80)  NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE editorial_posts (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug         VARCHAR(190) NOT NULL,
  image        VARCHAR(255) NULL,
  title_fr     VARCHAR(255) NOT NULL, title_en   VARCHAR(255) NOT NULL, title_ar   VARCHAR(255) NOT NULL,
  excerpt_fr   TEXT NULL,             excerpt_en TEXT NULL,             excerpt_ar TEXT NULL,
  body_fr      MEDIUMTEXT NULL,       body_en    MEDIUMTEXT NULL,       body_ar    MEDIUMTEXT NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_editorial_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vidéos / publications TikTok & Instagram (liées au compte client)
CREATE TABLE social_posts (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  platform   ENUM('instagram','tiktok') NOT NULL,
  handle     VARCHAR(100) NOT NULL,
  image      VARCHAR(255) NOT NULL,
  url        VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Campagnes e-mail envoyées à la mailing list
CREATE TABLE campaigns (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject     VARCHAR(190) NOT NULL,
  body        MEDIUMTEXT NOT NULL,
  segment     VARCHAR(190) NULL COMMENT 'ex. FR · popup',
  recipients  INT UNSIGNED NOT NULL DEFAULT 0,
  sent_by     INT UNSIGNED NULL,
  sent_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_campaigns_user FOREIGN KEY (sent_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Journal d'activité du back-office (qui a fait quoi)
CREATE TABLE activity_log (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NULL,
  user_name  VARCHAR(150) NOT NULL,
  action     VARCHAR(60)  NOT NULL,
  entity     VARCHAR(255) NOT NULL,
  ip_address VARCHAR(45)  NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_activity_created (created_at),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 6. PARAMÈTRES & SMS
-- =====================================================================
CREATE TABLE settings (
  setting_key   VARCHAR(80)  NOT NULL,
  setting_value VARCHAR(500) NOT NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sms_logs (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  phone      VARCHAR(30)  NOT NULL,
  type       ENUM('otp','order','marketing') NOT NULL DEFAULT 'order',
  message    VARCHAR(500) NOT NULL,
  provider   VARCHAR(60)  NULL,
  status     ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  order_id   INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sms_phone (phone),
  CONSTRAINT fk_sms_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 7. ANALYTIQUE (dashboard commercial & marketing)
--    sessions, pages vues, entonnoir de conversion, provenance (IP / pays)
-- =====================================================================
CREATE TABLE sessions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_key  VARCHAR(64)  NOT NULL,
  visitor_key  VARCHAR(64)  NULL,
  user_id      INT UNSIGNED NULL,
  ip_address   VARCHAR(45)  NULL,
  country      CHAR(2)      NULL,
  city         VARCHAR(100) NULL,
  device       ENUM('desktop','mobile','tablet') NULL,
  user_agent   VARCHAR(300) NULL,
  referrer     VARCHAR(300) NULL,
  utm_source   VARCHAR(80)  NULL,
  started_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sessions_key (session_key),
  KEY idx_sessions_started (started_at),
  KEY idx_sessions_country (country),
  KEY idx_sessions_visitor (visitor_key, started_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE page_views (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NULL,
  url        VARCHAR(300) NOT NULL,
  viewed_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pv_session (session_id),
  KEY idx_pv_product (product_id, viewed_at),
  CONSTRAINT fk_pv_session FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT fk_pv_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Étapes franchies : permet de savoir où le client est resté bloqué
CREATE TABLE funnel_events (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id BIGINT UNSIGNED NOT NULL,
  step       ENUM('view_product','add_to_cart','view_cart','begin_checkout','submit_checkout','purchase') NOT NULL,
  product_id INT UNSIGNED NULL,
  order_id   INT UNSIGNED NULL,
  detail     VARCHAR(255) NULL COMMENT 'ex. champ en erreur, raison d''abandon',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_fe_session (session_id),
  KEY idx_fe_step (step, created_at),
  CONSTRAINT fk_fe_session FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 8. VUES POUR LES DASHBOARDS
-- =====================================================================
CREATE VIEW v_sales_by_day AS
  SELECT DATE(created_at) AS day, COUNT(*) AS orders_count, SUM(total) AS revenue
  FROM orders WHERE status NOT IN ('cancelled','returned')
  GROUP BY DATE(created_at);

CREATE VIEW v_top_sold AS
  SELECT id, name, brand_id, sold_count FROM products WHERE is_active = 1 ORDER BY sold_count DESC;

CREATE VIEW v_top_viewed AS
  SELECT id, name, brand_id, views_count FROM products WHERE is_active = 1 ORDER BY views_count DESC;

CREATE VIEW v_low_stock AS
  SELECT id, name, sku, stock FROM products WHERE is_active = 1 AND stock <= 5 ORDER BY stock;

CREATE VIEW v_sessions_by_day AS
  SELECT DATE(started_at) AS day, COUNT(*) AS sessions, COUNT(DISTINCT user_id) AS logged_users
  FROM sessions GROUP BY DATE(started_at);

-- Entonnoir : nombre de sessions distinctes par étape
CREATE VIEW v_funnel AS
  SELECT step, COUNT(DISTINCT session_id) AS sessions FROM funnel_events GROUP BY step;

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
-- Configuration SEO (une seule ligne JSON, modifiable par le superadmin)
CREATE TABLE IF NOT EXISTS seo_config (
  id         TINYINT UNSIGNED NOT NULL,
  data       MEDIUMTEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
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

-- Éditorial : rubriques « Espace Inspiration » (marque du mois, tutoriels, tendances, guides d'achat)
ALTER TABLE editorial_posts ADD COLUMN category ENUM('brand','tutorial','trend','guide') NOT NULL DEFAULT 'tutorial' AFTER slug;

-- Sécurité du back-office : verrouillage de compte + double authentification TOTP + codes de secours
ALTER TABLE users
  ADD COLUMN failed_logins  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN locked_until   DATETIME NULL,
  ADD COLUMN totp_secret    VARCHAR(255) NULL,
  ADD COLUMN totp_enabled   TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN totp_last      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN totp_recovery  TEXT NULL,
  ADD COLUMN pw_changed_at  DATETIME NULL;
