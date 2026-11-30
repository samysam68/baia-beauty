<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/**
 * Accès générique (lecture / écriture / suppression) aux tables « simples » du catalogue et du marketing.
 * Les champs acceptés sont une LISTE BLANCHE (pas de mass-assignment) et toutes les requêtes sont paramétrées
 * (protection contre les injections SQL). Les entités sortent au même format JSON que le frontend attend.
 */
final class Collections
{
    public function __construct(private Connection $db) {}

    /** type : str|int|float|bool|date|dt|enum|l3|img|url|unsub ; c = colonne(s) ; req ; max ; min ; ro = lecture seule */
    public static function defs(): array
    {
        $l3 = static fn (string $p): array => ['t' => 'l3', 'c' => [$p . '_fr', $p . '_en', $p . '_ar']];
        return [
            'categories' => ['table' => 'categories', 'order' => 'sort_order, id', 'section' => 'catalog', 'label' => 'Catégorie', 'fields' => [
                'key' => ['t' => 'str', 'c' => 'slug', 'req' => 1, 'max' => 100, 'unique' => 1, 'regex' => '/^[a-z0-9-]+$/', 'msg' => 'Uniquement a-z, 0-9 et tirets'],
                'name' => $l3('name') + ['req' => 1],
                'img' => ['t' => 'img', 'c' => 'image'],
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 99],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            // Sous-catégorie : toujours rattachée à une catégorie (categoryId). L'identifiant d'URL (slug) est généré automatiquement.
            'subcategories' => ['table' => 'subcategories', 'order' => 'category_id, sort_order, id', 'section' => 'catalog', 'label' => 'Sous-catégorie', 'fields' => [
                'categoryId' => ['t' => 'int', 'c' => 'category_id', 'req' => 1, 'min' => 1, 'fk' => 'categories'],
                'key' => ['t' => 'str', 'c' => 'slug', 'ro' => 1],
                'name' => $l3('name') + ['req' => 1],
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 99],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'brands' => ['table' => 'brands', 'order' => 'name', 'section' => 'catalog', 'label' => 'Marque', 'fields' => [
                'name' => ['t' => 'str', 'c' => 'name', 'req' => 1, 'max' => 150],
                'img' => ['t' => 'img', 'c' => 'image'],
                'featured' => ['t' => 'bool', 'c' => 'is_brand_of_month', 'default' => 0],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'samples' => ['table' => 'samples', 'order' => 'id', 'section' => 'catalog', 'label' => 'Échantillon', 'fields' => [
                'name' => ['t' => 'str', 'c' => 'name', 'req' => 1, 'max' => 150],
                'note' => ['t' => 'str', 'c' => 'note', 'max' => 150],
                'img' => ['t' => 'img', 'c' => 'image'],
                'stock' => ['t' => 'int', 'c' => 'stock', 'min' => 0, 'req' => 1],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'heroSlides' => ['table' => 'hero_slides', 'order' => 'sort_order, id', 'section' => 'marketing', 'label' => 'Slide', 'fields' => [
                'img' => ['t' => 'img', 'c' => 'image', 'req' => 1],
                'video' => ['t' => 'img', 'c' => 'video'],
                'to' => ['t' => 'link', 'c' => 'link', 'req' => 1, 'max' => 255],
                'title' => $l3('title') + ['req' => 1],
                'text' => $l3('text'),
                'cta' => $l3('cta'),
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 9],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'posts' => ['table' => 'editorial_posts', 'order' => 'published_at DESC, id DESC', 'section' => 'marketing', 'label' => 'Article', 'fields' => [
                'img' => ['t' => 'img', 'c' => 'image'],
                'category' => ['t' => 'enum', 'c' => 'category', 'vals' => ['brand', 'tutorial', 'trend', 'guide'], 'default' => 'tutorial'],
                'title' => $l3('title') + ['req' => 1],
                'excerpt' => $l3('excerpt'),
                'body' => $l3('body'),
                'date' => ['t' => 'dt', 'c' => 'published_at', 'req' => 1],
                'published' => ['t' => 'bool', 'c' => 'is_published', 'default' => 1],
            ]],
            // Actualité des marques (accueil) : visuel + marque (facultative) + titre + texte + lien
            'brandNews' => ['table' => 'brand_news', 'order' => 'sort_order, id', 'section' => 'marketing', 'label' => 'Actualité', 'fields' => [
                'brandId' => ['t' => 'int', 'c' => 'brand_id', 'min' => 1, 'null' => 1, 'fk' => 'brands', 'fkMsg' => 'Marque introuvable'],
                'img' => ['t' => 'img', 'c' => 'image', 'req' => 1],
                'logo' => ['t' => 'img', 'c' => 'logo'],
                'title' => $l3('title'), // vide = nom de la marque liée
                'text' => $l3('text'),
                'link' => ['t' => 'link', 'c' => 'link', 'max' => 255],
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 99],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'social' => ['table' => 'social_posts', 'order' => 'sort_order, id', 'section' => 'marketing', 'label' => 'Publication', 'fields' => [
                'platform' => ['t' => 'enum', 'c' => 'platform', 'vals' => ['instagram', 'tiktok'], 'req' => 1],
                'handle' => ['t' => 'str', 'c' => 'handle', 'req' => 1, 'max' => 100],
                'img' => ['t' => 'img', 'c' => 'image', 'req' => 1],
                'url' => ['t' => 'url', 'c' => 'url', 'req' => 1, 'max' => 255],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'promos' => ['table' => 'promo_codes', 'order' => 'id', 'section' => 'marketing', 'label' => 'Code promo', 'fields' => [
                'code' => ['t' => 'str', 'c' => 'code', 'req' => 1, 'max' => 30, 'unique' => 1, 'upper' => 1, 'regex' => '/^[A-Z0-9_-]{3,30}$/', 'msg' => '3 à 30 caractères : lettres, chiffres, - ou _'],
                'type' => ['t' => 'enum', 'c' => 'type', 'vals' => ['percent', 'fixed'], 'req' => 1],
                'value' => ['t' => 'float', 'c' => 'value', 'min' => 0.01, 'req' => 1],
                'minOrder' => ['t' => 'float', 'c' => 'min_order', 'min' => 0, 'default' => 0],
                'maxUses' => ['t' => 'int', 'c' => 'max_uses', 'min' => 1, 'null' => 1],
                'used' => ['t' => 'int', 'c' => 'used_count', 'ro' => 1],
                'firstOrderOnly' => ['t' => 'bool', 'c' => 'first_order_only', 'default' => 0],
                'start' => ['t' => 'date', 'c' => 'starts_at', 'null' => 1],
                'end' => ['t' => 'date', 'c' => 'ends_at', 'null' => 1],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'shipping' => ['table' => 'shipping_zones', 'order' => 'id', 'section' => 'shipping', 'label' => 'Zone de livraison', 'fields' => [
                'country' => ['t' => 'enum', 'c' => 'country', 'vals' => ['DZ', 'TN'], 'req' => 1],
                'mode' => ['t' => 'enum', 'c' => 'mode', 'vals' => ['free', 'fixed', 'free_from'], 'req' => 1],
                'fee' => ['t' => 'float', 'c' => 'fee', 'min' => 0, 'default' => 0],
                'threshold' => ['t' => 'float', 'c' => 'free_threshold', 'min' => 0, 'default' => 0],
                'daysMin' => ['t' => 'int', 'c' => 'delivery_days_min', 'min' => 0, 'default' => 2],
                'daysMax' => ['t' => 'int', 'c' => 'delivery_days_max', 'min' => 0, 'default' => 4],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'shippingRates' => ['table' => 'shipping_rates', 'order' => 'country, region', 'section' => 'shipping', 'label' => 'Tarif wilaya', 'fields' => [
                'country' => ['t' => 'enum', 'c' => 'country', 'vals' => ['DZ', 'TN'], 'req' => 1],
                'region' => ['t' => 'str', 'c' => 'region', 'req' => 1, 'max' => 100],
                'homeFee' => ['t' => 'float', 'c' => 'home_fee', 'min' => 0, 'req' => 1],
                'deskFee' => ['t' => 'float', 'c' => 'desk_fee', 'min' => 0, 'req' => 1],
                'daysMin' => ['t' => 'int', 'c' => 'days_min', 'min' => 0, 'default' => 2],
                'daysMax' => ['t' => 'int', 'c' => 'days_max', 'min' => 0, 'default' => 4],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'pages' => ['table' => 'cms_pages', 'order' => 'id', 'section' => 'marketing', 'label' => 'Page', 'fields' => [
                'key' => ['t' => 'str', 'c' => 'slug', 'ro' => 1],
                'title' => $l3('title') + ['req' => 1],
                'body' => $l3('body'),
                'img' => ['t' => 'img', 'c' => 'image'],
                'published' => ['t' => 'bool', 'c' => 'is_published', 'default' => 1],
            ]],
            'faqs' => ['table' => 'faqs', 'order' => 'sort_order, id', 'section' => 'marketing', 'label' => 'Question', 'fields' => [
                'question' => $l3('question') + ['req' => 1],
                'answer' => $l3('answer') + ['req' => 1],
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 99],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'team' => ['table' => 'team_members', 'order' => 'sort_order, id', 'section' => 'marketing', 'label' => 'Membre', 'fields' => [
                'name' => ['t' => 'str', 'c' => 'name', 'req' => 1, 'max' => 150],
                'role' => $l3('role'),
                'bio' => $l3('bio'),
                'img' => ['t' => 'img', 'c' => 'image'],
                'order' => ['t' => 'int', 'c' => 'sort_order', 'min' => 0, 'default' => 99],
                'active' => ['t' => 'bool', 'c' => 'is_active', 'default' => 1],
            ]],
            'messages' => ['table' => 'contact_messages', 'order' => 'created_at DESC, id DESC', 'section' => 'marketing', 'label' => 'Message', 'fields' => [
                'name' => ['t' => 'str', 'c' => 'name', 'ro' => 1],
                'email' => ['t' => 'str', 'c' => 'email', 'ro' => 1],
                'phone' => ['t' => 'str', 'c' => 'phone', 'ro' => 1],
                'subject' => ['t' => 'str', 'c' => 'subject', 'ro' => 1],
                'message' => ['t' => 'str', 'c' => 'message', 'ro' => 1],
                'status' => ['t' => 'enum', 'c' => 'status', 'vals' => ['new', 'read'], 'default' => 'new'],
                'date' => ['t' => 'dt', 'c' => 'created_at', 'ro' => 1],
            ]],
            'subscribers' => ['table' => 'newsletter_subscribers', 'order' => 'subscribed_at DESC', 'section' => 'marketing', 'label' => 'Abonné', 'fields' => [
                'email' => ['t' => 'email', 'c' => 'email', 'req' => 1, 'max' => 190, 'unique' => 1, 'lower' => 1],
                'source' => ['t' => 'enum', 'c' => 'source', 'vals' => ['popup', 'footer', 'checkout', 'account', 'admin'], 'default' => 'admin'],
                'lang' => ['t' => 'enum', 'c' => 'lang', 'vals' => ['fr', 'en', 'ar'], 'default' => 'fr'],
                'promo' => ['t' => 'str', 'c' => 'promo_code_sent', 'max' => 40, 'null' => 1],
                'date' => ['t' => 'dt', 'c' => 'subscribed_at', 'ro' => 1],
                'active' => ['t' => 'unsub', 'c' => 'unsubscribed_at', 'default' => 1],
            ]],
        ];
    }

    public static function iso(?string $dt): ?string
    {
        return $dt === null ? null : (new \DateTimeImmutable($dt, new \DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.000\Z');
    }

    public function out(array $def, array $row): array
    {
        $o = ['id' => (int) $row['id']];
        foreach ($def['fields'] as $k => $f) {
            $c = $f['c'];
            switch ($f['t']) {
                case 'l3': $o[$k] = ['fr' => (string) ($row[$c[0]] ?? ''), 'en' => (string) ($row[$c[1]] ?? ''), 'ar' => (string) ($row[$c[2]] ?? '')]; break;
                case 'int': $o[$k] = $row[$c] === null ? null : (int) $row[$c]; break;
                case 'float': $o[$k] = $row[$c] === null ? null : (float) $row[$c]; break;
                case 'bool': $o[$k] = (bool) $row[$c]; break;
                case 'unsub': $o[$k] = $row[$c] === null; break;
                case 'date': $o[$k] = $row[$c] === null ? null : substr((string) $row[$c], 0, 10); break;
                case 'dt': $o[$k] = self::iso($row[$c]); break;
                default: $o[$k] = $row[$c] === null ? '' : (string) $row[$c];
            }
        }
        return $o;
    }

    public function all(string $coll, bool $publicOnly = false): array
    {
        $def = self::defs()[$coll];
        $where = '';
        if ($publicOnly) {
            $where = match ($coll) { 'posts', 'pages' => 'WHERE is_published = 1', 'subscribers', 'promos', 'messages' => 'WHERE 1=0', default => isset($def['fields']['active']) ? 'WHERE is_active = 1' : '' };
        }
        $rows = $this->db->fetchAllAssociative("SELECT * FROM {$def['table']} $where ORDER BY {$def['order']}");
        return array_map(fn ($r) => $this->out($def, $r), $rows);
    }

    public function find(string $coll, int $id): ?array
    {
        $def = self::defs()[$coll];
        $row = $this->db->fetchAssociative("SELECT * FROM {$def['table']} WHERE id = ?", [$id]);
        return $row ? $this->out($def, $row) : null;
    }

    /** @return array{0:array<string,mixed>,1:array<string,string>} [colonnes validées, erreurs] */
    private function validate(array $def, array $in, ?int $id): array
    {
        $cols = [];
        $err = [];
        $creating = $id === null;
        foreach ($def['fields'] as $k => $f) {
            if (!empty($f['ro'])) continue;
            $has = array_key_exists($k, $in);
            if (!$has) {
                if ($creating) {
                    if (!empty($f['req']) && !array_key_exists('default', $f)) { $err[$k] = 'Champ requis'; }
                    elseif (array_key_exists('default', $f)) { $this->put($cols, $f, $f['default']); }
                }
                continue;
            }
            $v = $in[$k];
            $t = $f['t'];
            if ($t === 'l3') {
                $v = is_array($v) ? $v : [];
                $vals = [];
                foreach (['fr', 'en', 'ar'] as $i => $l) { $s = trim((string) ($v[$l] ?? '')); if (mb_strlen($s) > 20000) { $err[$k] = 'Texte trop long'; } $vals[$i] = $s; }
                if (!empty($f['req']) && $vals[0] === '') $err[$k] = 'Le français est requis';
                foreach ($f['c'] as $i => $col) $cols[$col] = $vals[$i];
                continue;
            }
            if ($v === null || $v === '') {
                if (!empty($f['req'])) { $err[$k] = 'Champ requis'; continue; }
                if ($t === 'bool' || $t === 'unsub') $v = false;
                else { $cols[$f['c']] = in_array($t, ['str', 'img', 'url', 'link', 'email'], true) && empty($f['null']) ? '' : null; if (!empty($f['null']) || !in_array($t, ['int', 'float'], true)) continue; }
            }
            switch ($t) {
                case 'str': case 'email': case 'url': case 'link': case 'img':
                    $s = trim((string) $v);
                    if (!empty($f['lower'])) $s = mb_strtolower($s);
                    if (!empty($f['upper'])) $s = mb_strtoupper($s);
                    if (mb_strlen($s) > ($f['max'] ?? 255)) { $err[$k] = 'Trop long (' . ($f['max'] ?? 255) . ' caractères max)'; break; }
                    if ($t === 'email' && !filter_var($s, FILTER_VALIDATE_EMAIL)) { $err[$k] = 'E-mail invalide'; break; }
                    if ($t === 'url' && !preg_match('#^https://#i', $s)) { $err[$k] = 'Le lien doit commencer par https://'; break; }
                    if ($t === 'link' && !preg_match('#^(/|https?://)#i', $s)) { $err[$k] = 'Lien relatif (/…) ou https://…'; break; }
                    if ($t === 'img' && $s !== '' && !preg_match('#^(/|https?://)#i', $s)) { $err[$k] = 'Image : chemin (/…) ou URL https://…'; break; }
                    if (isset($f['regex']) && !preg_match($f['regex'], $s)) { $err[$k] = $f['msg'] ?? 'Format invalide'; break; }
                    $cols[$f['c']] = $s;
                    break;
                case 'int':
                    if (!is_numeric($v) || (int) $v != $v) { $err[$k] = 'Nombre entier requis'; break; }
                    if (isset($f['min']) && $v < $f['min']) { $err[$k] = 'Valeur minimale : ' . $f['min']; break; }
                    $cols[$f['c']] = (int) $v; break;
                case 'float':
                    if (!is_numeric($v)) { $err[$k] = 'Nombre requis'; break; }
                    if (isset($f['min']) && $v < $f['min']) { $err[$k] = 'Valeur minimale : ' . $f['min']; break; }
                    $cols[$f['c']] = (float) $v; break;
                case 'bool': $cols[$f['c']] = $v ? 1 : 0; break;
                case 'unsub': $cols[$f['c']] = $v ? null : (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s'); break;
                case 'enum':
                    if (!in_array($v, $f['vals'], true)) { $err[$k] = 'Valeur invalide'; break; }
                    $cols[$f['c']] = $v; break;
                case 'date':
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v)) { $err[$k] = 'Date invalide'; break; }
                    $cols[$f['c']] = $v . ' 00:00:00'; break;
                case 'dt':
                    try { $cols[$f['c']] = (new \DateTimeImmutable((string) $v))->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d H:i:s'); } catch (\Throwable) { $err[$k] = 'Date invalide'; }
                    break;
            }
            if (!empty($f['fk']) && isset($cols[$f['c']]) && !isset($err[$k]) && !$this->db->fetchOne("SELECT id FROM {$f['fk']} WHERE id = ?", [$cols[$f['c']]])) {
                $err[$k] = $f['fkMsg'] ?? 'Catégorie introuvable';
            }
            if (!empty($f['unique']) && isset($cols[$f['c']]) && !isset($err[$k])) {
                $n = $this->db->fetchOne("SELECT COUNT(*) FROM {$def['table']} WHERE {$f['c']} = ? AND id <> ?", [$cols[$f['c']], $id ?? 0]);
                if ((int) $n > 0) $err[$k] = 'Valeur déjà utilisée';
            }
        }
        return [$cols, $err];
    }

    private function put(array &$cols, array $f, mixed $default): void
    {
        if ($f['t'] === 'l3') { foreach ($f['c'] as $c) $cols[$c] = ''; return; }
        if ($f['t'] === 'unsub') { $cols[$f['c']] = $default ? null : (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s'); return; }
        $cols[$f['c']] = $default;
    }

    /** @return array{entity:?array,errors:array<string,string>} */
    public function save(string $coll, array $in, ?int $id): array
    {
        $def = self::defs()[$coll];
        [$cols, $err] = $this->validate($def, $in, $id);
        if ($id !== null && !$this->db->fetchOne("SELECT id FROM {$def['table']} WHERE id = ?", [$id])) return ['entity' => null, 'errors' => ['_' => 'Élément introuvable']];
        if ($err) return ['entity' => null, 'errors' => $err];
        $now = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s');
        if ($id === null) {
            // colonnes NOT NULL sans valeur fournie par l'utilisateur
            if ($coll === 'subcategories') $cols['slug'] = $this->slug($def['table'], (string) ($cols['name_fr'] ?? 'sous-categorie'));
            if ($coll === 'brands') $cols['slug'] = $this->slug($def['table'], (string) ($cols['name'] ?? 'marque'));
            if ($coll === 'posts') $cols['slug'] = $this->slug($def['table'], (string) ($cols['title_fr'] ?? 'article'));
            if ($coll === 'social') $cols['sort_order'] = 99;
            if ($coll === 'subscribers') $cols['subscribed_at'] = $now;
            $this->db->insert($def['table'], $cols);
            $id = (int) $this->db->lastInsertId();
        } elseif ($cols) {
            $this->db->update($def['table'], $cols, ['id' => $id]);
        }
        if ($coll === 'brands' && !empty($cols['is_brand_of_month'])) $this->db->executeStatement('UPDATE brands SET is_brand_of_month = 0 WHERE id <> ?', [$id]);
        return ['entity' => $this->find($coll, $id), 'errors' => []];
    }

    public function slug(string $table, string $text): string
    {
        // accents retirés explicitement (iconv TRANSLIT donne « ? » sous Windows : « sèche » → « s-eche »)
        $text = strtr(mb_strtolower($text), ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'à' => 'a', 'â' => 'a', 'ä' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c', 'œ' => 'oe', 'æ' => 'ae']);
        $base = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text))), '-') ?: 'item';
        $slug = substr($base, 0, 100);
        $i = 1;
        while ($this->db->fetchOne("SELECT COUNT(*) FROM $table WHERE slug = ?", [$slug]) > 0) $slug = substr($base, 0, 90) . '-' . (++$i);
        return $slug;
    }

    public function delete(string $coll, int $id): void
    {
        $def = self::defs()[$coll];
        $this->db->delete($def['table'], ['id' => $id]);
    }
}
