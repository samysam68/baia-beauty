<?php
/**
 * Génère deploy/release-2026-11-30.sql : mise à jour de la base EN LIGNE (TiDB) avec les modifications
 * du document client « Analyse site internet » (30/11/2026), à partir de la base LOCALE.
 *
 * Les numéros (id) des marques et produits diffèrent entre local et en ligne : tout est donc retrouvé par
 * des clés stables — marque par son NOM, produit par son code EAN (sku), catégorie / page par leur slug.
 * Le script SQL produit est rejouable sans risque (IF NOT EXISTS, mises à jour ciblées).
 *
 * Usage : php deploy/make_release_sql.php
 *         puis appliquer : php deploy/render/import_db.php deploy/release-2026-11-30.sql   (variables DB_* de TiDB)
 */
$pdo = new PDO('mysql:host=127.0.0.1;port=3307;dbname=baia;charset=utf8mb4', 'root', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$q = fn ($v) => $v === null ? 'NULL' : $pdo->quote((string) $v);
$out = ["-- Généré par deploy/make_release_sql.php — " . date('Y-m-d H:i'), 'SET NAMES utf8mb4;'];

// 1) Structure : table des actualités de marques + colonnes de variantes produit (syntaxe TiDB, rejouable)
$out[] = "CREATE TABLE IF NOT EXISTS brand_news (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT, brand_id INT UNSIGNED NULL, image VARCHAR(255) NOT NULL, logo VARCHAR(255) NULL,
  title_fr VARCHAR(150) NOT NULL, title_en VARCHAR(150) NOT NULL DEFAULT '', title_ar VARCHAR(150) NOT NULL DEFAULT '',
  text_fr VARCHAR(500) NOT NULL DEFAULT '', text_en VARCHAR(500) NOT NULL DEFAULT '', text_ar VARCHAR(500) NOT NULL DEFAULT '',
  link VARCHAR(255) NULL, sort_order INT NOT NULL DEFAULT 0, is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id), KEY idx_brand_news_brand (brand_id),
  CONSTRAINT fk_brand_news_brand FOREIGN KEY (brand_id) REFERENCES brands (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";
$out[] = 'ALTER TABLE products ADD COLUMN IF NOT EXISTS group_code VARCHAR(60) NULL AFTER subcategory_id;';
$out[] = 'ALTER TABLE products ADD COLUMN IF NOT EXISTS variant_label VARCHAR(80) NULL AFTER group_code;';
$out[] = 'ALTER TABLE products ADD COLUMN IF NOT EXISTS variant_color CHAR(7) NULL AFTER variant_label;';
$out[] = 'ALTER TABLE products ADD INDEX IF NOT EXISTS idx_products_group (group_code);';

// 2) Actualités des marques : remplacées par celles du local, marque retrouvée par son nom
$out[] = 'DELETE FROM brand_news;';
foreach ($pdo->query('SELECT n.*, b.name AS brand_name FROM brand_news n LEFT JOIN brands b ON b.id = n.brand_id ORDER BY n.sort_order, n.id') as $n) {
    $brand = $n['brand_name'] === null ? 'NULL' : '(SELECT id FROM brands WHERE name = ' . $q($n['brand_name']) . ' LIMIT 1)';
    $out[] = 'INSERT INTO brand_news (brand_id, image, logo, title_fr, title_en, title_ar, text_fr, text_en, text_ar, link, sort_order, is_active) VALUES ('
        . implode(', ', [$brand, $q($n['image']), $q($n['logo']), $q($n['title_fr']), $q($n['title_en']), $q($n['title_ar']), $q($n['text_fr']), $q($n['text_en']), $q($n['text_ar']), $q($n['link']), (int) $n['sort_order'], (int) $n['is_active']]) . ');';
}

// 3) Photos des catégories (par slug)
foreach ($pdo->query('SELECT slug, image FROM categories') as $c) {
    $out[] = 'UPDATE categories SET image = ' . $q($c['image']) . ' WHERE slug = ' . $q($c['slug']) . ';';
}

// 4) Page « À propos » (nouveau texte du client, FR / EN / AR)
$a = $pdo->query("SELECT * FROM cms_pages WHERE slug = 'about'")->fetch(PDO::FETCH_ASSOC);
if ($a) {
    $out[] = 'UPDATE cms_pages SET ' . implode(', ', array_map(fn ($k) => "$k = " . $q($a[$k]), ['title_fr', 'title_en', 'title_ar', 'body_fr', 'body_en', 'body_ar'])) . " WHERE slug = 'about';";
}

// 5) Coordonnées (e-mail et téléphone du client)
foreach ($pdo->query("SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('contactEmail', 'contactPhone')") as $s) {
    $out[] = 'INSERT INTO settings (setting_key, setting_value) VALUES (' . $q($s['setting_key']) . ', ' . $q($s['setting_value']) . ') ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);';
}

// 6) Variantes (formats / teintes) : par code EAN, en lots
$rows = $pdo->query('SELECT sku, group_code, variant_label, variant_color FROM products WHERE group_code IS NOT NULL')->fetchAll(PDO::FETCH_ASSOC);
foreach (array_chunk($rows, 200) as $chunk) {
    $g = $l = $c = '';
    $skus = [];
    foreach ($chunk as $r) {
        $k = $q($r['sku']);
        $skus[] = $k;
        $g .= " WHEN $k THEN " . $q($r['group_code']);
        $l .= " WHEN $k THEN " . $q($r['variant_label']);
        $c .= " WHEN $k THEN " . $q($r['variant_color']);
    }
    $out[] = "UPDATE products SET group_code = CASE sku$g END, variant_label = CASE sku$l END, variant_color = CASE sku$c END WHERE sku IN (" . implode(',', $skus) . ');';
}

$path = __DIR__ . '/release-2026-11-30.sql';
file_put_contents($path, implode("\n", $out) . "\n");
echo count($out) . " instructions, dont " . count($rows) . " produits regroupés -> $path\n";
