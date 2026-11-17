<?php

namespace App\Service;

use Doctrine\DBAL\Connection;
use Symfony\Component\HttpFoundation\Request;

/**
 * SEO technique : balises <title>/meta/Open Graph/canonical, données structurées schema.org (JSON-LD),
 * sitemap.xml, robots.txt, et contenu HTML « pré-rendu » injecté dans la page pour les moteurs de recherche
 * (l'application React le remplace dès qu'elle démarre).
 */
final class Seo
{
    public function __construct(private Connection $db, private Settings $settings, private Products $products, private Collections $cols, private Reviews $reviews, private SeoConfig $cfg) {}

    private static function h(?string $s): string
    {
        return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function cut(string $s, int $n = 155): string
    {
        $s = trim(preg_replace('/\s+/', ' ', strip_tags($s)) ?? '');
        return mb_strlen($s) > $n ? rtrim(mb_substr($s, 0, $n - 1)) . '…' : $s;
    }

    public function baseUrl(Request $r): string
    {
        $s = trim((string) ($this->settings->all()['siteUrl'] ?? ''));
        if ($s !== '' && preg_match('#^https?://#i', $s)) return rtrim($s, '/');
        $env = Sms::env('SITE_URL');
        return $env !== '' ? rtrim($env, '/') : $r->getSchemeAndHttpHost();
    }

    private function abs(string $base, ?string $url): ?string
    {
        if (!$url) return null;
        return preg_match('#^https?://#i', $url) ? $url : $base . (str_starts_with($url, '/') ? '' : '/') . $url;
    }

    public function robots(Request $r): string
    {
        $rb = $this->cfg->get()['robots'];
        if (!$rb['index']) return "# Site non indexé (réglage SEO du back-office)\nUser-agent: *\nDisallow: /\n";
        $out = "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /cart\nDisallow: /checkout\nDisallow: /account\nDisallow: /order/\nDisallow: /search\n";
        foreach (array_filter(preg_split('/\R/', (string) $rb['disallow']) ?: []) as $p) $out .= 'Disallow: ' . $p . "\n";
        return $out . "\nSitemap: " . $this->baseUrl($r) . "/sitemap.xml\n";
    }

    public function sitemap(Request $r): string
    {
        $b = $this->baseUrl($r);
        $urls = [['/', null, 'daily', '1.0'], ['/shop', null, 'daily', '0.9'], ['/new', null, 'daily', '0.8'], ['/brands', null, 'weekly', '0.7'], ['/editorial', null, 'weekly', '0.6'], ['/about', null, 'monthly', '0.5'], ['/contact', null, 'monthly', '0.5'], ['/faq', null, 'monthly', '0.6'], ['/team', null, 'monthly', '0.5']];
        $sm = $this->cfg->get()['sitemap'];
        if ($sm['categories']) foreach ($this->db->fetchAllAssociative('SELECT slug FROM categories WHERE is_active = 1 ORDER BY sort_order') as $c) $urls[] = ['/c/' . $c['slug'], null, 'daily', '0.8'];
        if ($sm['brands']) foreach ($this->db->fetchAllAssociative('SELECT id FROM brands WHERE is_active = 1') as $x) $urls[] = ['/b/' . $x['id'], null, 'weekly', '0.6'];
        if ($sm['products']) foreach ($this->db->fetchAllAssociative('SELECT id, updated_at FROM products WHERE is_active = 1') as $x) $urls[] = ['/p/' . $x['id'], $x['updated_at'], 'weekly', '0.9'];
        if ($sm['posts']) foreach ($this->db->fetchAllAssociative('SELECT id, published_at FROM editorial_posts WHERE is_published = 1') as $x) $urls[] = ['/editorial/' . $x['id'], $x['published_at'], 'monthly', '0.5'];
        $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
        foreach ($urls as [$path, $mod, $freq, $prio]) {
            $xml .= '  <url><loc>' . self::h($b . $path) . '</loc>' . ($mod ? '<lastmod>' . substr((string) $mod, 0, 10) . '</lastmod>' : '') . "<changefreq>$freq</changefreq><priority>$prio</priority></url>\n";
        }
        return $xml . "</urlset>\n";
    }

    /** @return array{title:string,description:string,canonical:string,image:?string,type:string,robots:string,jsonld:list<array>,body:string,status:int} */
    public function meta(string $path, Request $r): array
    {
        $s = $this->settings->all();
        $c = $this->cfg->get();
        $base = $this->baseUrl($r);
        $shop = (string) ($c['siteName'] ?: $s['shopName']);
        $T = fn (string $k, string $f, array $v): string => SeoConfig::fmt((string) $c['templates'][$k][$f]['fr'], $v + ['site' => $shop, 'currency' => $s['currency']]);
        $kw = implode(', ', $c['keywords']['fr']);
        $m = ['title' => ($c['home']['title']['fr'] ?: $shop), 'description' => $c['home']['description']['fr'], 'canonical' => $base . $path, 'image' => $this->abs($base, $c['social']['ogImage'] ?: '/brand/hero-1.jpg'),
            'type' => 'website', 'robots' => $c['robots']['index'] ? 'index,follow,max-image-preview:large' : 'noindex,nofollow', 'jsonld' => [], 'body' => '', 'status' => 200, 'keywords' => $kw];
        $org = ['@type' => ['Organization', 'OnlineStore'], 'name' => $shop, 'legalName' => $s['legalName'], 'url' => $base, 'logo' => $base . '/brand/logo-marine.png', 'image' => $m['image'],
            'description' => $c['home']['description']['fr'], 'slogan' => $c['tagline']['fr'], 'keywords' => $kw, 'email' => $s['contactEmail'],
            'telephone' => $s['contactPhone'],
            'address' => ['@type' => 'PostalAddress', 'streetAddress' => $s['address'], 'addressLocality' => $c['org']['city'], 'postalCode' => $c['org']['postalCode'], 'addressCountry' => 'DZ'],
            'areaServed' => array_map(fn ($x) => ['@type' => 'Country', 'name' => $x === 'DZ' ? 'Algérie' : 'Tunisie'], $c['org']['areaServed']),
            'sameAs' => array_values(array_filter([$s['instagram'], $s['tiktok'], $s['facebook']])), 'contactPoint' => ['@type' => 'ContactPoint', 'telephone' => $s['contactPhone'], 'contactType' => 'customer service', 'availableLanguage' => ['French', 'Arabic', 'English']]];
        if ($c['org']['foundingYear'] !== '') $org['foundingDate'] = $c['org']['foundingYear'];
        $org = array_filter($org, fn ($v) => $v !== '' && $v !== []);
        $crumbs = function (array $items) use ($base): array {
            $list = [];
            foreach ($items as $i => [$name, $url]) $list[] = ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $name, 'item' => $base . $url];
            return ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => $list];
        };

        if ($path === '/' || $path === '') {
            $m['canonical'] = $base . '/';
            $m['jsonld'][] = ['@context' => 'https://schema.org'] + $org;
            $m['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'WebSite', 'name' => $shop, 'url' => $base, 'potentialAction' => ['@type' => 'SearchAction', 'target' => $base . '/search?q={search_term_string}', 'query-input' => 'required name=search_term_string']];
            $m['body'] = '<h1>' . self::h($shop) . ' — ' . self::h($m['title']) . '</h1><p>' . self::h($m['description']) . '</p>' . $this->navHtml() . $this->productsHtml('SELECT p.id, p.name, p.price FROM products p WHERE p.is_active = 1 ORDER BY p.sold_count DESC LIMIT 12', 'Meilleures ventes');
        } elseif (preg_match('#^/p/(\d+)$#', $path, $x)) {
            $p = $this->products->find((int) $x[1]);
            if (!$p || !$p['active']) { $m['status'] = 404; $m['title'] = 'Produit introuvable | ' . $shop; $m['robots'] = 'noindex'; return $m; }
            $brand = (string) $this->db->fetchOne('SELECT name FROM brands WHERE id = ?', [$p['brandId']]);
            $cat = $this->db->fetchAssociative('SELECT slug, name_fr FROM categories WHERE slug = ?', [$p['cat']]) ?: ['slug' => $p['cat'], 'name_fr' => ''];
            $meta = $this->db->fetchAssociative('SELECT meta_title, meta_description FROM products WHERE id = ?', [$p['id']]) ?: [];
            $price = $p['sizes'] ? min(array_column($p['sizes'], 'price')) : $p['price'];
            $vars = ['name' => $p['name'], 'brand' => $brand, 'category' => (string) $cat['name_fr'], 'price' => number_format((float) $price, 0, ',', ' '), 'description' => self::cut((string) $p['desc']['fr'], 110)];
            $m['title'] = ($meta['meta_title'] ?? '') ?: $T('product', 'title', $vars);
            $m['description'] = self::cut(($meta['meta_description'] ?? '') ?: $T('product', 'description', $vars), 300);
            $m['image'] = $this->abs($base, $p['img']);
            $m['type'] = 'product';
            $sum = $this->reviews->summary($p['id']);
            $ld = ['@context' => 'https://schema.org', '@type' => 'Product', 'name' => $p['name'], 'sku' => $p['sku'], 'image' => array_values(array_filter(array_map(fn ($i) => $this->abs($base, $i), array_merge([$p['img']], $p['gallery'])))),
                'description' => self::cut($p['desc']['fr'] ?: $m['description'], 300), 'brand' => ['@type' => 'Brand', 'name' => $brand], 'category' => (string) $cat['name_fr'],
                'offers' => ['@type' => 'Offer', 'url' => $base . $path, 'priceCurrency' => $s['currency'], 'price' => (string) $price, 'priceValidUntil' => gmdate('Y-12-31'),
                    'seller' => ['@type' => 'Organization', 'name' => $shop],
                    'availability' => $p['stock'] > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', 'itemCondition' => 'https://schema.org/NewCondition']];
            if (preg_match('/^\d{13}$/', (string) $p['sku'])) $ld['gtin13'] = $p['sku'];
            if ($sum['count'] > 0) $ld['aggregateRating'] = ['@type' => 'AggregateRating', 'ratingValue' => $sum['average'], 'reviewCount' => $sum['count']];
            $m['jsonld'][] = $ld;
            $m['jsonld'][] = $crumbs([['Accueil', '/'], [$cat['name_fr'] ?: 'Boutique', '/c/' . $cat['slug']], [$p['name'], $path]]);
            $m['body'] = '<h1>' . self::h($p['name']) . '</h1><p>' . self::h($brand) . '</p><p>' . self::h($p['desc']['fr']) . '</p><p>' . self::h((string) $price) . ' ' . self::h($s['currency']) . '</p>'
                . ($sum['count'] ? '<p>' . $sum['average'] . '/5 (' . $sum['count'] . ' avis)</p>' : '') . $this->navHtml();
        } elseif (preg_match('#^/c/([a-z0-9-]+)$#', $path, $x)) {
            $c = $this->db->fetchAssociative('SELECT * FROM categories WHERE slug = ? AND is_active = 1', [$x[1]]);
            if (!$c) { $m['status'] = 404; $m['title'] = 'Catégorie introuvable | ' . $shop; $m['robots'] = 'noindex'; return $m; }
            $m['title'] = $T('category', 'title', ['category' => $c['name_fr']]);
            $m['description'] = $T('category', 'description', ['category' => $c['name_fr']]);
            $m['image'] = $this->abs($base, $c['image']);
            $m['jsonld'][] = $crumbs([['Accueil', '/'], [$c['name_fr'], $path]]);
            $m['body'] = '<h1>' . self::h($c['name_fr']) . '</h1><p>' . self::h($m['description']) . '</p>' . $this->productsHtml('SELECT p.id, p.name, p.price FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_active = 1 AND c.slug = ' . $this->db->quote($x[1]) . ' ORDER BY p.sold_count DESC', $c['name_fr']) . $this->navHtml();
        } elseif ($path === '/shop' || $path === '/new') {
            $m['title'] = $T($path === '/new' ? 'new' : 'shop', 'title', []);
            $m['description'] = $T($path === '/new' ? 'new' : 'shop', 'description', []);
            $m['body'] = '<h1>' . self::h($m['title']) . '</h1>' . $this->productsHtml('SELECT p.id, p.name, p.price FROM products p WHERE p.is_active = 1' . ($path === '/new' ? ' AND p.is_new = 1' : '') . ' ORDER BY p.sold_count DESC LIMIT 60', 'Produits') . $this->navHtml();
        } elseif ($path === '/brands') {
            $m['title'] = 'Toutes les marques de beauté | ' . $shop;
            $items = '';
            foreach ($this->db->fetchAllAssociative('SELECT id, name FROM brands WHERE is_active = 1 ORDER BY name') as $b) $items .= '<li><a href="/b/' . $b['id'] . '">' . self::h($b['name']) . '</a></li>';
            $m['body'] = '<h1>Marques</h1><ul>' . $items . '</ul>';
        } elseif (preg_match('#^/b/(\d+)$#', $path, $x)) {
            $b = $this->db->fetchAssociative('SELECT * FROM brands WHERE id = ? AND is_active = 1', [$x[1]]);
            if (!$b) { $m['status'] = 404; $m['robots'] = 'noindex'; $m['title'] = 'Marque introuvable | ' . $shop; return $m; }
            $m['title'] = $T('brand', 'title', ['brand' => $b['name']]);
            $m['description'] = $T('brand', 'description', ['brand' => $b['name']]);
            $m['image'] = $this->abs($base, $b['image']);
            $m['body'] = '<h1>' . self::h($b['name']) . '</h1>' . $this->productsHtml('SELECT p.id, p.name, p.price FROM products p WHERE p.is_active = 1 AND p.brand_id = ' . (int) $b['id'], $b['name']);
        } elseif ($path === '/about' || $path === '/contact') {
            $slug = ltrim($path, '/');
            $pg = $this->db->fetchAssociative('SELECT * FROM cms_pages WHERE slug = ? AND is_published = 1', [$slug]);
            if (!$pg) { $m['status'] = 404; $m['robots'] = 'noindex'; $m['title'] = 'Page introuvable | ' . $shop; return $m; }
            $m['title'] = $pg['title_fr'] . ' | ' . $shop;
            $m['description'] = self::cut((string) ($pg['body_fr'] ?: $m['description']));
            $m['body'] = '<h1>' . self::h($pg['title_fr']) . '</h1>' . implode('', array_map(fn ($t) => '<p>' . self::h(trim($t)) . '</p>', preg_split('/\R{2,}/', (string) $pg['body_fr']) ?: []));
            if ($slug === 'contact') {
                $m['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'ContactPage', 'name' => $pg['title_fr'], 'url' => $base . $path];
                $m['body'] .= '<p>' . self::h((string) $s['contactEmail']) . ' · ' . self::h((string) $s['contactPhone']) . ' · ' . self::h((string) $s['address']) . '</p>';
            }
            $m['jsonld'][] = $crumbs([['Accueil', '/'], [$pg['title_fr'], $path]]);
        } elseif ($path === '/faq') {
            $qs = $this->db->fetchAllAssociative('SELECT question_fr, answer_fr FROM faqs WHERE is_active = 1 ORDER BY sort_order, id');
            $m['title'] = 'FAQ : questions fréquentes | ' . $shop;
            $m['description'] = 'Paiement à la livraison, délais, retours, authenticité : toutes les réponses à vos questions sur ' . $shop . '.';
            $m['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(fn ($q) => ['@type' => 'Question', 'name' => $q['question_fr'], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $q['answer_fr']]], $qs)];
            $m['jsonld'][] = $crumbs([['Accueil', '/'], ['FAQ', '/faq']]);
            $m['body'] = '<h1>FAQ</h1>' . implode('', array_map(fn ($q) => '<h2>' . self::h($q['question_fr']) . '</h2><p>' . self::h($q['answer_fr']) . '</p>', $qs));
        } elseif ($path === '/team') {
            $tm = $this->db->fetchAllAssociative('SELECT name, role_fr, bio_fr, image FROM team_members WHERE is_active = 1 ORDER BY sort_order, id');
            $m['title'] = 'Notre équipe | ' . $shop;
            $m['description'] = 'Découvrez les fondateurs et l’équipe de ' . $shop . ' : des passionnés de beauté à votre service en Algérie et en Tunisie.';
            if ($tm) $m['image'] = $this->abs($base, $tm[0]['image']);
            $m['jsonld'][] = $crumbs([['Accueil', '/'], ['Notre équipe', '/team']]);
            $m['body'] = '<h1>Notre équipe</h1>' . implode('', array_map(fn ($x) => '<h2>' . self::h($x['name']) . '</h2><p>' . self::h((string) $x['role_fr']) . '</p><p>' . self::h((string) $x['bio_fr']) . '</p>', $tm));
        } elseif ($path === '/editorial') {
            $m['title'] = 'Éditorial : conseils beauté et tendances | ' . $shop;
            $items = '';
            foreach ($this->db->fetchAllAssociative('SELECT id, title_fr, excerpt_fr FROM editorial_posts WHERE is_published = 1 ORDER BY published_at DESC') as $a) $items .= '<li><a href="/editorial/' . $a['id'] . '">' . self::h($a['title_fr']) . '</a> — ' . self::h($a['excerpt_fr']) . '</li>';
            $m['body'] = '<h1>Éditorial</h1><ul>' . $items . '</ul>';
        } elseif (preg_match('#^/editorial/(\d+)$#', $path, $x)) {
            $a = $this->db->fetchAssociative('SELECT * FROM editorial_posts WHERE id = ? AND is_published = 1', [$x[1]]);
            if (!$a) { $m['status'] = 404; $m['robots'] = 'noindex'; $m['title'] = 'Article introuvable | ' . $shop; return $m; }
            $m['title'] = $a['title_fr'] . ' | ' . $shop;
            $m['description'] = self::cut((string) ($a['excerpt_fr'] ?: $a['body_fr']));
            $m['image'] = $this->abs($base, $a['image']);
            $m['type'] = 'article';
            $m['jsonld'][] = ['@context' => 'https://schema.org', '@type' => 'Article', 'headline' => $a['title_fr'], 'image' => $m['image'], 'datePublished' => Collections::iso($a['published_at']), 'author' => ['@type' => 'Organization', 'name' => $shop], 'publisher' => $org];
            $m['jsonld'][] = $crumbs([['Accueil', '/'], ['Éditorial', '/editorial'], [$a['title_fr'], $path]]);
            $m['body'] = '<h1>' . self::h($a['title_fr']) . '</h1><p>' . self::h($a['body_fr']) . '</p>';
        } else {
            // pages transactionnelles / privées : non indexées
            $m['robots'] = 'noindex,nofollow';
            $m['title'] = (str_starts_with($path, '/admin') ? 'Back-office' : (str_starts_with($path, '/cart') ? 'Panier' : (str_starts_with($path, '/checkout') ? 'Commande' : (str_starts_with($path, '/account') ? 'Mon compte' : $shop)))) . ' | ' . $shop;
        }
        if ($m['description'] === '') $m['description'] = ($s['seoDescription'] ?: $shop);
        return $m;
    }

    private function verificationTags(): string
    {
        $t = $this->cfg->get()['tracking'];
        return ($t['googleVerification'] !== '' ? '<meta name="google-site-verification" content="' . self::h($t['googleVerification']) . '">' . "\n" : '')
            . ($t['bingVerification'] !== '' ? '<meta name="msvalidate.01" content="' . self::h($t['bingVerification']) . '">' . "\n" : '');
    }

    /** Scripts de suivi (identifiants déjà validés par expression régulière à l'enregistrement). */
    private function trackingHead(): string
    {
        $t = $this->cfg->get()['tracking'];
        $o = '';
        if ($t['gtm'] !== '') $o .= "<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','" . $t['gtm'] . "');</script>\n";
        if ($t['ga4'] !== '') $o .= '<script async src="https://www.googletagmanager.com/gtag/js?id=' . $t['ga4'] . '"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","' . $t['ga4'] . "\");</script>\n";
        if ($t['metaPixel'] !== '') $o .= "<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','" . $t['metaPixel'] . "');fbq('track','PageView');</script>\n";
        if ($t['tiktokPixel'] !== '') $o .= "<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie'],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var n='https://analytics.tiktok.com/i18n/pixel/events.js';ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=n,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]={};var o=document.createElement('script');o.type='text/javascript',o.async=!0,o.src=n+'?sdkid='+e+'&lib='+t;var a=document.getElementsByTagName('script')[0];a.parentNode.insertBefore(o,a)};ttq.load('" . $t['tiktokPixel'] . "');ttq.page()}(window,document,'ttq');</script>\n";
        return $o;
    }

    private function trackingBody(): string
    {
        $g = $this->cfg->get()['tracking']['gtm'];
        return $g !== '' ? '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=' . $g . '" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>' : '';
    }

    private function navHtml(): string
    {
        $items = '';
        foreach ($this->db->fetchAllAssociative('SELECT slug, name_fr FROM categories WHERE is_active = 1 ORDER BY sort_order') as $c) $items .= '<li><a href="/c/' . self::h($c['slug']) . '">' . self::h($c['name_fr']) . '</a></li>';
        return '<nav><ul>' . $items . '<li><a href="/brands">Marques</a></li><li><a href="/new">Nouveautés</a></li><li><a href="/editorial">Éditorial</a></li></ul></nav>';
    }

    private function productsHtml(string $sql, string $title): string
    {
        $items = '';
        foreach ($this->db->fetchAllAssociative($sql) as $p) $items .= '<li><a href="/p/' . $p['id'] . '">' . self::h($p['name']) . '</a> — ' . self::h((string) $p['price']) . '</li>';
        return $items ? '<h2>' . self::h($title) . '</h2><ul>' . $items . '</ul>' : '';
    }

    /** Injecte les balises SEO et le contenu pré-rendu dans le index.html de l'application. */
    public function render(string $html, array $m, string $lang = 'fr'): string
    {
        $t = self::h($m['title']);
        $d = self::h(self::cut($m['description'], 300));
        $tags = "<title>$t</title>\n"
            . '<meta name="description" content="' . $d . '">' . "\n"
            . '<meta name="robots" content="' . self::h($m['robots']) . '">' . "\n"
            . '<link rel="canonical" href="' . self::h($m['canonical']) . '">' . "\n"
            . '<link rel="alternate" hreflang="x-default" href="' . self::h($m['canonical']) . '">' . "\n"
            . '<meta property="og:site_name" content="' . self::h((string) $this->settings->all()['shopName']) . '">' . "\n"
            . '<meta property="og:type" content="' . self::h($m['type']) . '">' . "\n"
            . '<meta property="og:title" content="' . $t . '">' . "\n"
            . '<meta property="og:description" content="' . $d . '">' . "\n"
            . '<meta property="og:url" content="' . self::h($m['canonical']) . '">' . "\n"
            . '<meta property="og:locale" content="fr_FR">' . "\n"
            . '<meta property="og:locale:alternate" content="en_US">' . "\n"
            . '<meta property="og:locale:alternate" content="ar_AR">' . "\n"
            . (!empty($m['keywords']) ? '<meta name="keywords" content="' . self::h(self::cut($m['keywords'], 400)) . '">' . "\n" : '')
            . $this->verificationTags()
            . ($m['image'] ? '<meta property="og:image" content="' . self::h($m['image']) . '">' . "\n" : '')
            . '<meta name="twitter:card" content="' . ($m['image'] ? 'summary_large_image' : 'summary') . '">' . "\n"
            . '<meta name="twitter:title" content="' . $t . '">' . "\n"
            . '<meta name="twitter:description" content="' . $d . '">' . "\n";
        foreach ($m['jsonld'] as $ld) $tags .= '<script type="application/ld+json">' . json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) . "</script>\n";
        $html = preg_replace('#<title>.*?</title>#s', '', $html, 1) ?? $html;
        if (!str_starts_with((string) parse_url((string) $m['canonical'], PHP_URL_PATH), '/admin')) $tags .= $this->trackingHead(); // aucun suivi marketing dans le back-office
        $html = preg_replace('#<meta name="description"[^>]*>#i', '', $html, 1) ?? $html;
        $html = str_replace('</head>', $tags . '</head>', $html);
        $html = preg_replace('#<body([^>]*)>#', '<body$1>' . $this->trackingBody(), $html, 1) ?? $html;
        $html = preg_replace('#<html lang="[^"]*"#', '<html lang="' . $lang . '"', $html, 1) ?? $html;
        if ($m['body'] !== '') $html = preg_replace_callback('#<div id="root"></div>#', fn () => '<div id="root"><main data-prerender="true">' . $m['body'] . '</main></div>', $html, 1) ?? $html;
        return $html;
    }
}
