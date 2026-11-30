-- Variantes de produit (formats d'un même parfum, teintes d'un même maquillage) :
-- les produits qui partagent le même group_code sont affichés comme UN seul produit, avec un sélecteur sur la fiche.
ALTER TABLE products ADD COLUMN group_code VARCHAR(60) NULL AFTER subcategory_id;
ALTER TABLE products ADD COLUMN variant_label VARCHAR(80) NULL AFTER group_code;
ALTER TABLE products ADD COLUMN variant_color CHAR(7) NULL AFTER variant_label;
ALTER TABLE products ADD KEY idx_products_group (group_code);
