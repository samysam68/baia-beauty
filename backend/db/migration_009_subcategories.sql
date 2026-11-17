-- Sous-catégories : chaque sous-catégorie appartient à UNE catégorie ; un produit peut avoir une sous-catégorie (facultatif).
CREATE TABLE IF NOT EXISTS subcategories (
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

ALTER TABLE products ADD COLUMN subcategory_id INT UNSIGNED NULL AFTER category_id;
ALTER TABLE products ADD KEY idx_products_subcategory (subcategory_id);
ALTER TABLE products ADD CONSTRAINT fk_products_subcategory FOREIGN KEY (subcategory_id) REFERENCES subcategories (id) ON DELETE SET NULL;
