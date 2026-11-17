<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/**
 * Configuration SEO modifiable par le superadmin (table seo_config, une seule ligne JSON).
 * Les valeurs sont validées sur une liste blanche : jamais de HTML libre, identifiants de suivi contrôlés par expression régulière.
 */
final class SeoConfig
{
    public const LANGS = ['fr', 'en', 'ar'];

    public function __construct(private Connection $db) {}

    private static function l3(string $fr, string $en, string $ar): array
    {
        return ['fr' => $fr, 'en' => $en, 'ar' => $ar];
    }

    public static function defaults(): array
    {
        return [
            'siteName' => 'BAÏA BEAUTY',
            'tagline' => self::l3('Parfums de luxe, soins et maquillage', 'Luxury fragrance, skincare and makeup', 'عطور فاخرة، عناية ومكياج'),
            'home' => [
                'title' => self::l3('BAÏA BEAUTY | Parfums de luxe, soins et maquillage en Algérie & Tunisie',
                    'BAÏA BEAUTY | Luxury perfumes, skincare & makeup in Algeria & Tunisia',
                    'بايا بيوتي | عطور فاخرة، عناية بالبشرة ومكياج في الجزائر وتونس'),
                'description' => self::l3('Boutique beauté en ligne en Algérie et en Tunisie : parfums Tom Ford, Jo Malone, Prada, soins Clinique, Dr.Jart+ et maquillage. Produits 100 % authentiques, paiement à la livraison.',
                    'Online beauty store in Algeria and Tunisia: Tom Ford, Jo Malone, Prada perfumes, Clinique and Dr.Jart+ skincare, makeup. 100% authentic products, cash on delivery.',
                    'متجر جمال إلكتروني في الجزائر وتونس: عطور توم فورد، جو مالون، برادا، عناية كلينيك ودكتور جارت ومكياج. منتجات أصلية 100٪ والدفع عند الاستلام.'),
            ],
            'keywords' => [
                'fr' => ['parfum de luxe Algérie', 'parfum Tunisie', 'acheter parfum en ligne Algérie', 'Tom Ford Algérie', 'Jo Malone Algérie', 'Clinique Algérie', 'Dr.Jart+ Algérie', 'soins du visage', 'maquillage Algérie', 'paiement à la livraison', 'BAÏA BEAUTY'],
                'en' => ['luxury perfume Algeria', 'perfume Tunisia', 'buy perfume online Algeria', 'Tom Ford Algeria', 'Jo Malone Algeria', 'Clinique Algeria', 'skincare Algeria', 'makeup Algeria', 'cash on delivery', 'BAIA BEAUTY'],
                'ar' => ['عطور فاخرة الجزائر', 'عطور تونس', 'شراء عطور اونلاين', 'توم فورد الجزائر', 'جو مالون الجزائر', 'كلينيك الجزائر', 'عناية بالبشرة', 'مكياج الجزائر', 'الدفع عند الاستلام', 'بايا بيوتي'],
            ],
            'templates' => [
                'product' => [
                    'title' => self::l3('{name} – {brand} | {site}', '{name} – {brand} | {site}', '{name} – {brand} | {site}'),
                    'description' => self::l3('Achetez {name} ({brand}) chez {site} à {price} {currency}. 100 % authentique, livraison Algérie et Tunisie, paiement à la livraison.',
                        'Buy {name} ({brand}) online at {site} for {price} {currency}. 100% authentic, delivery in Algeria and Tunisia, cash on delivery.',
                        'اشتري {name} ({brand}) من {site} بسعر {price} {currency}. منتج أصلي 100٪، توصيل إلى الجزائر وتونس والدفع عند الاستلام.'),
                ],
                'category' => [
                    'title' => self::l3('{category} : achat en ligne en Algérie et en Tunisie | {site}', '{category}: shop online in Algeria and Tunisia | {site}', '{category}: تسوقي أونلاين في الجزائر وتونس | {site}'),
                    'description' => self::l3('Découvrez notre sélection « {category} » : les plus grandes marques, produits authentiques et paiement à la livraison en Algérie et en Tunisie.',
                        'Discover our "{category}" selection: top brands, authentic products and cash on delivery in Algeria and Tunisia.',
                        'اكتشفي تشكيلة «{category}»: أشهر الماركات، منتجات أصلية والدفع عند الاستلام في الجزائر وتونس.'),
                ],
                'brand' => [
                    'title' => self::l3('{brand} : produits authentiques en Algérie et Tunisie | {site}', '{brand}: authentic products in Algeria and Tunisia | {site}', '{brand}: منتجات أصلية في الجزائر وتونس | {site}'),
                    'description' => self::l3('Tous les produits {brand} sur {site} : parfums, soins et maquillage 100 % authentiques, paiement à la livraison.',
                        'All {brand} products at {site}: 100% authentic perfumes, skincare and makeup, cash on delivery.',
                        'جميع منتجات {brand} على {site}: عطور وعناية ومكياج أصلي 100٪ والدفع عند الاستلام.'),
                ],
                'shop' => [
                    'title' => self::l3('Boutique : parfums, soins et maquillage | {site}', 'Shop: perfumes, skincare and makeup | {site}', 'المتجر: عطور وعناية ومكياج | {site}'),
                    'description' => self::l3('Parcourez tout le catalogue {site} : plus de 1 000 produits de luxe, livrés en Algérie et en Tunisie.',
                        'Browse the whole {site} catalogue: over 1,000 luxury products delivered in Algeria and Tunisia.',
                        'تصفحي كامل كتالوج {site}: أكثر من 1000 منتج فاخر يصلك في الجزائر وتونس.'),
                ],
                'new' => [
                    'title' => self::l3('Nouveautés beauté et parfums | {site}', 'New beauty and fragrance arrivals | {site}', 'جديد الجمال والعطور | {site}'),
                    'description' => self::l3('Les dernières nouveautés parfums, soins et maquillage chez {site}.', 'The latest fragrance, skincare and makeup arrivals at {site}.', 'أحدث العطور والعناية والمكياج على {site}.'),
                ],
            ],
            'social' => ['ogImage' => '/brand/hero-1.jpg', 'twitter' => ''],
            'org' => ['city' => 'Alger', 'postalCode' => '', 'foundingYear' => '', 'areaServed' => ['DZ', 'TN']],
            'tracking' => ['googleVerification' => '', 'bingVerification' => '', 'ga4' => '', 'gtm' => '', 'metaPixel' => '', 'tiktokPixel' => ''],
            'robots' => ['index' => true, 'disallow' => '', 'extra' => ''],
            'sitemap' => ['categories' => true, 'brands' => true, 'products' => true, 'posts' => true],
        ];
    }

    public function get(): array
    {
        $d = self::defaults();
        $raw = $this->db->fetchOne('SELECT data FROM seo_config WHERE id = 1');
        $saved = $raw ? json_decode((string) $raw, true) : null;
        return is_array($saved) ? self::merge($d, $saved) : $d;
    }

    /** Fusion récursive limitée aux clés connues ; les listes (mots-clés, pays) remplacent la valeur par défaut. */
    private static function merge(array $def, array $in): array
    {
        $out = $def;
        foreach ($def as $k => $v) {
            if (!array_key_exists($k, $in)) continue;
            if (is_array($v) && array_is_list($v)) $out[$k] = is_array($in[$k]) ? $in[$k] : $v;
            elseif (is_array($v)) $out[$k] = is_array($in[$k]) ? self::merge($v, $in[$k]) : $v;
            else $out[$k] = is_array($in[$k]) ? $v : $in[$k];
        }
        return $out;
    }

    /** Partie utile au navigateur (titres/descriptions/mots-clés) : aucun identifiant sensible. */
    public function public(): array
    {
        $c = $this->get();
        return ['siteName' => $c['siteName'], 'tagline' => $c['tagline'], 'home' => $c['home'], 'keywords' => $c['keywords'], 'templates' => $c['templates'], 'social' => $c['social'], 'index' => (bool) $c['robots']['index']];
    }

    /** @return array{errors:array<string,string>} */
    public function save(array $in): array
    {
        $e = [];
        $d = self::defaults();
        $c = self::merge($d, $in);
        $str = function (string $path, string $v, int $max, bool $req = false) use (&$e): string {
            $v = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $v) ?? '');
            if ($req && $v === '') $e[$path] = 'Champ requis';
            if (mb_strlen($v) > $max) { $e[$path] = "Maximum $max caractères"; $v = mb_substr($v, 0, $max); }
            return $v;
        };
        $c['siteName'] = $str('siteName', (string) $c['siteName'], 80, true);
        foreach (self::LANGS as $l) {
            $c['tagline'][$l] = $str("tagline.$l", (string) $c['tagline'][$l], 120);
            $c['home']['title'][$l] = $str("home.title.$l", (string) $c['home']['title'][$l], 120, $l === 'fr');
            $c['home']['description'][$l] = $str("home.description.$l", (string) $c['home']['description'][$l], 320);
            foreach (array_keys($c['templates']) as $t) {
                $c['templates'][$t]['title'][$l] = $str("templates.$t.title.$l", (string) $c['templates'][$t]['title'][$l], 160);
                $c['templates'][$t]['description'][$l] = $str("templates.$t.description.$l", (string) $c['templates'][$t]['description'][$l], 360);
            }
            $kw = [];
            foreach ((array) $c['keywords'][$l] as $k) {
                $k = $str("keywords.$l", (string) $k, 80);
                if ($k !== '' && !in_array(mb_strtolower($k), array_map('mb_strtolower', $kw), true)) $kw[] = $k;
            }
            $c['keywords'][$l] = array_slice($kw, 0, 60);
        }
        $img = $str('social.ogImage', (string) $c['social']['ogImage'], 255);
        if ($img !== '' && !preg_match('#^(/|https://)#', $img)) $e['social.ogImage'] = 'Chemin /… ou lien https://';
        $c['social']['ogImage'] = $img;
        $tw = ltrim($str('social.twitter', (string) $c['social']['twitter'], 40), '@');
        if ($tw !== '' && !preg_match('/^\w{1,15}$/', $tw)) $e['social.twitter'] = 'Identifiant invalide';
        $c['social']['twitter'] = $tw;
        $c['org']['city'] = $str('org.city', (string) $c['org']['city'], 80);
        $c['org']['postalCode'] = $str('org.postalCode', (string) $c['org']['postalCode'], 20);
        $fy = $str('org.foundingYear', (string) $c['org']['foundingYear'], 4);
        if ($fy !== '' && !preg_match('/^(19|20)\d{2}$/', $fy)) $e['org.foundingYear'] = 'Année invalide';
        $c['org']['foundingYear'] = $fy;
        $c['org']['areaServed'] = array_values(array_intersect(['DZ', 'TN'], array_map('strval', (array) $c['org']['areaServed'])));
        // Identifiants de suivi : format strict (ils sont insérés dans des scripts)
        $rules = ['googleVerification' => ['/^[A-Za-z0-9_-]{10,100}$/', 'Code de vérification invalide'], 'bingVerification' => ['/^[A-Za-z0-9_-]{10,100}$/', 'Code invalide'],
            'ga4' => ['/^G-[A-Z0-9]{6,14}$/', 'Format G-XXXXXXXXXX'], 'gtm' => ['/^GTM-[A-Z0-9]{4,10}$/', 'Format GTM-XXXXXXX'],
            'metaPixel' => ['/^\d{8,20}$/', 'Identifiant numérique'], 'tiktokPixel' => ['/^[A-Z0-9]{10,30}$/', 'Identifiant invalide']];
        foreach ($rules as $k => [$re, $msg]) {
            $v = $str("tracking.$k", (string) $c['tracking'][$k], 100);
            if ($v !== '' && !preg_match($re, $v)) $e["tracking.$k"] = $msg;
            $c['tracking'][$k] = $v;
        }
        $c['robots']['index'] = (bool) $c['robots']['index'];
        $lines = [];
        foreach (preg_split('/\R/', (string) $c['robots']['disallow']) ?: [] as $p) {
            $p = trim($p);
            if ($p === '') continue;
            if (!preg_match('#^/[A-Za-z0-9/_\-.*?=&%$]*$#', $p)) { $e['robots.disallow'] = "Chemin invalide : $p (doit commencer par /)"; continue; }
            $lines[] = mb_substr($p, 0, 120);
        }
        $c['robots']['disallow'] = implode("\n", array_slice($lines, 0, 40));
        $c['robots']['extra'] = '';
        foreach (['categories', 'brands', 'products', 'posts'] as $k) $c['sitemap'][$k] = (bool) $c['sitemap'][$k];
        if ($e) return ['errors' => $e];
        $this->db->executeStatement('INSERT INTO seo_config (id, data) VALUES (1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)', [json_encode($c, JSON_UNESCAPED_UNICODE)]);
        return ['errors' => []];
    }

    /** Remplace {name}, {brand}, {category}, {price}, {currency}, {site}, {description}… et nettoie les espaces / séparateurs orphelins. */
    public static function fmt(string $tpl, array $vars): string
    {
        $out = preg_replace_callback('/\{(\w+)\}/', fn ($m) => (string) ($vars[$m[1]] ?? ''), $tpl) ?? $tpl;
        $out = preg_replace('/\s+/', ' ', $out) ?? $out;
        $out = preg_replace('/(\s[|–-])+\s*$/u', '', trim($out)) ?? $out;
        return trim($out);
    }
}
