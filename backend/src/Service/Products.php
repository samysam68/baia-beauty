<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

final class Products
{
    public function __construct(private Connection $db) {}

    /** @return list<array<string,mixed>> produits au format attendu par le frontend */
    public function all(bool $publicOnly = false, ?int $onlyId = null): array
    {
        $where = [];
        $params = [];
        if ($publicOnly) $where[] = 'p.is_active = 1';
        if ($onlyId !== null) { $where[] = 'p.id = ?'; $params[] = $onlyId; }
        $sql = 'SELECT p.*, c.slug AS cat_key FROM products p JOIN categories c ON c.id = p.category_id'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY p.id';
        $rows = $this->db->fetchAllAssociative($sql, $params);
        if (!$rows) return [];

        $imgs = $shades = $sizes = [];
        foreach ($this->db->fetchAllAssociative('SELECT * FROM product_images ORDER BY sort_order, id') as $r) $imgs[$r['product_id']][] = $r;
        foreach ($this->db->fetchAllAssociative('SELECT * FROM product_shades ORDER BY sort_order, id') as $r) $shades[$r['product_id']][] = ['name' => $r['name'], 'color' => $r['color_hex']];
        foreach ($this->db->fetchAllAssociative('SELECT * FROM product_sizes ORDER BY sort_order, id') as $r) $sizes[$r['product_id']][] = ['label' => $r['label'], 'price' => (float) $r['price']];

        $out = [];
        foreach ($rows as $r) {
            $id = (int) $r['id'];
            $list = $imgs[$id] ?? [];
            $main = null;
            $gallery = [];
            foreach ($list as $im) { if ($main === null && $im['is_main']) $main = $im['url']; else $gallery[] = $im['url']; }
            if ($main === null && $gallery) $main = array_shift($gallery);
            $out[] = [
                'id' => $id, 'brandId' => (int) $r['brand_id'], 'cat' => $r['cat_key'], 'sub' => $r['subcategory_id'] === null ? null : (int) $r['subcategory_id'], 'sku' => $r['sku'], 'name' => $r['name'],
                'desc' => ['fr' => (string) $r['description_fr'], 'en' => (string) $r['description_en'], 'ar' => (string) $r['description_ar']],
                'howTo' => ['fr' => (string) $r['how_to_fr'], 'en' => (string) $r['how_to_en'], 'ar' => (string) $r['how_to_ar']],
                'video' => (string) $r['video'], 'metaTitle' => (string) $r['meta_title'], 'metaDescription' => (string) $r['meta_description'],
                'price' => (float) $r['price'], 'oldPrice' => $r['old_price'] === null ? null : (float) $r['old_price'],
                'stock' => (int) $r['stock'], 'badge' => $r['badge'], 'isNew' => (bool) $r['is_new'], 'active' => (bool) $r['is_active'],
                'img' => $main ?? '', 'gallery' => $gallery, 'shades' => $shades[$id] ?? [], 'sizes' => $sizes[$id] ?? [],
                'rating' => (float) $r['rating_avg'], 'reviews' => (int) $r['reviews_count'], 'views' => (int) $r['views_count'], 'sold' => (int) $r['sold_count'],
                'createdAt' => substr((string) $r['created_at'], 0, 10),
            ];
        }
        return $out;
    }

    public function find(int $id): ?array
    {
        return $this->all(false, $id)[0] ?? null;
    }

    private static function okImg(string $s): bool
    {
        return (bool) preg_match('#^(/|https?://)#i', $s) && strlen($s) <= 255;
    }

    /** @return array{entity:?array,errors:array<string,string>} */
    public function save(array $in, ?int $id): array
    {
        $e = [];
        $name = trim((string) ($in['name'] ?? ''));
        $sku = trim((string) ($in['sku'] ?? ''));
        if ($name === '' || mb_strlen($name) > 190) $e['name'] = 'Nom requis (190 caractères max)';
        if ($sku === '' || mb_strlen($sku) > 60) $e['sku'] = 'SKU requis (60 caractères max)';
        elseif ($this->db->fetchOne('SELECT COUNT(*) FROM products WHERE sku = ? AND id <> ?', [$sku, $id ?? 0]) > 0) $e['sku'] = 'SKU déjà utilisé';
        $brandId = (int) ($in['brandId'] ?? 0);
        if (!$this->db->fetchOne('SELECT id FROM brands WHERE id = ?', [$brandId])) $e['brandId'] = 'Marque requise';
        $catId = $this->db->fetchOne('SELECT id FROM categories WHERE slug = ?', [(string) ($in['cat'] ?? '')]);
        if (!$catId) $e['cat'] = 'Catégorie requise';
        // Sous-catégorie facultative, mais elle doit appartenir à la catégorie choisie
        $subId = ($in['sub'] ?? null) === null || $in['sub'] === '' ? null : (int) $in['sub'];
        if ($subId !== null && $catId && !$this->db->fetchOne('SELECT id FROM subcategories WHERE id = ? AND category_id = ?', [$subId, (int) $catId])) $e['sub'] = 'Cette sous-catégorie n\'appartient pas à la catégorie choisie';
        $price = $in['price'] ?? null;
        if (!is_numeric($price) || $price <= 0) $e['price'] = 'Prix supérieur à 0';
        $old = ($in['oldPrice'] ?? null) === null || $in['oldPrice'] === '' ? null : $in['oldPrice'];
        if ($old !== null && (!is_numeric($old) || $old <= ($price ?? 0))) $e['oldPrice'] = "L'ancien prix doit dépasser le prix actuel";
        $stock = $in['stock'] ?? null;
        if (!is_numeric($stock) || (int) $stock != $stock || $stock < 0) $e['stock'] = 'Stock entier ≥ 0';
        $img = trim((string) ($in['img'] ?? ''));
        if ($img === '' || !self::okImg($img)) $e['img'] = 'Image principale requise (chemin /… ou URL https://…)';
        $gallery = array_values(array_filter(array_map('strval', (array) ($in['gallery'] ?? [])), fn ($g) => $g !== ''));
        foreach ($gallery as $g) if (!self::okImg($g)) $e['gallery'] = 'Image invalide';
        $shades = [];
        foreach ((array) ($in['shades'] ?? []) as $s) {
            $n = trim((string) ($s['name'] ?? '')); $c = (string) ($s['color'] ?? '');
            if ($n === '' || !preg_match('/^#[0-9a-fA-F]{6}$/', $c)) $e['shades'] = 'Chaque teinte : nom + couleur valide';
            else $shades[] = [$n, strtolower($c)];
        }
        $sizes = [];
        foreach ((array) ($in['sizes'] ?? []) as $s) {
            $l = trim((string) ($s['label'] ?? '')); $p = $s['price'] ?? 0;
            if ($l === '' || !is_numeric($p) || $p <= 0) $e['sizes'] = 'Chaque taille : libellé + prix > 0';
            else $sizes[] = [$l, (float) $p];
        }
        $video = trim((string) ($in['video'] ?? ''));
        if ($video !== '' && !self::okImg($video)) $e['video'] = 'Vidéo invalide (chemin /… ou URL https://…)';
        $metaTitle = trim((string) ($in['metaTitle'] ?? ''));
        $metaDesc = trim((string) ($in['metaDescription'] ?? ''));
        if (mb_strlen($metaTitle) > 190) $e['metaTitle'] = 'Titre SEO trop long (190 max)';
        if (mb_strlen($metaDesc) > 300) $e['metaDescription'] = 'Description SEO trop longue (300 max)';
        $badge = $in['badge'] ?? null;
        if ($badge !== null && $badge !== '' && !in_array($badge, ['new', 'bestSeller', 'sale'], true)) $e['badge'] = 'Badge invalide';
        if ($id !== null && !$this->db->fetchOne('SELECT id FROM products WHERE id = ?', [$id])) return ['entity' => null, 'errors' => ['_' => 'Produit introuvable']];
        if ($e) return ['entity' => null, 'errors' => $e];

        $l3 = fn (string $k, string $l): string => mb_substr(trim((string) (($in[$k] ?? [])[$l] ?? '')), 0, 5000);
        $cols = [
            'brand_id' => $brandId, 'category_id' => (int) $catId, 'subcategory_id' => $subId, 'sku' => $sku, 'name' => $name,
            'description_fr' => $l3('desc', 'fr'), 'description_en' => $l3('desc', 'en'), 'description_ar' => $l3('desc', 'ar'),
            'how_to_fr' => $l3('howTo', 'fr'), 'how_to_en' => $l3('howTo', 'en'), 'how_to_ar' => $l3('howTo', 'ar'),
            'price' => (float) $price, 'old_price' => $old === null ? null : (float) $old, 'stock' => (int) $stock,
            'video' => $video ?: null, 'meta_title' => $metaTitle ?: null, 'meta_description' => $metaDesc ?: null,
            'badge' => $badge ?: null, 'is_new' => !empty($in['isNew']) ? 1 : 0, 'is_active' => !empty($in['active']) ? 1 : 0,
        ];

        $this->db->beginTransaction();
        try {
            if ($id === null) {
                $cols['slug'] = $this->uniqueSlug($name);
                $cols['created_at'] = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s');
                $this->db->insert('products', $cols);
                $id = (int) $this->db->lastInsertId();
            } else {
                $this->db->update('products', $cols, ['id' => $id]);
                foreach (['product_images', 'product_shades', 'product_sizes'] as $t) $this->db->delete($t, ['product_id' => $id]);
            }
            $this->db->insert('product_images', ['product_id' => $id, 'url' => $img, 'alt' => $name, 'sort_order' => 0, 'is_main' => 1]);
            foreach ($gallery as $i => $g) $this->db->insert('product_images', ['product_id' => $id, 'url' => $g, 'alt' => $name, 'sort_order' => $i + 1, 'is_main' => 0]);
            foreach ($shades as $i => [$n, $c]) $this->db->insert('product_shades', ['product_id' => $id, 'name' => $n, 'color_hex' => $c, 'sort_order' => $i]);
            foreach ($sizes as $i => [$l, $p]) $this->db->insert('product_sizes', ['product_id' => $id, 'label' => $l, 'price' => $p, 'sort_order' => $i]);
            $this->db->commit();
        } catch (\Throwable $t) {
            $this->db->rollBack();
            throw $t;
        }
        return ['entity' => $this->find($id), 'errors' => []];
    }

    public function setStock(int $id, int $stock): ?array
    {
        $this->db->update('products', ['stock' => max(0, $stock)], ['id' => $id]);
        return $this->find($id);
    }

    public function delete(int $id): void
    {
        $this->db->delete('products', ['id' => $id]); // order_items.product_id passe à NULL (ON DELETE SET NULL)
    }

    private function uniqueSlug(string $name): string
    {
        $base = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name))), '-') ?: 'produit';
        $slug = substr($base, 0, 170);
        $i = 1;
        while ($this->db->fetchOne('SELECT COUNT(*) FROM products WHERE slug = ?', [$slug]) > 0) $slug = substr($base, 0, 160) . '-' . (++$i);
        return $slug;
    }
}
