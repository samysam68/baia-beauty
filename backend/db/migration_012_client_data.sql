-- Donnees du client : prix en euros (recalcules en dinars avec le taux du back-office) + onglet Details (benefices, notes olfactives, ingredients...)
ALTER TABLE products ADD COLUMN price_eur DECIMAL(10,2) NULL AFTER old_price;
ALTER TABLE products ADD COLUMN details_fr TEXT NULL AFTER how_to_ar;
ALTER TABLE products ADD COLUMN details_en TEXT NULL AFTER details_fr;
ALTER TABLE products ADD COLUMN details_ar TEXT NULL AFTER details_en;
INSERT IGNORE INTO settings (setting_key, setting_value) VALUES ('eurRate', '177.6');
