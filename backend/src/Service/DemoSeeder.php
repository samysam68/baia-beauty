<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Remplit MySQL avec un catalogue, des comptes et un historique réaliste (commandes + trafic) pour la démonstration. */
final class DemoSeeder
{
    private const TABLES = ['funnel_events', 'page_views', 'sessions', 'sms_logs', 'activity_log', 'campaigns', 'settings', 'order_status_history', 'order_items', 'orders',
        'cart_items', 'carts', 'shipping_zones', 'shipping_rates', 'cms_pages', 'faqs', 'contact_messages', 'promo_codes', 'samples', 'wishlists', 'reviews', 'search_logs', 'otp_codes', 'product_sizes', 'product_shades', 'product_images', 'products', 'brand_news', 'brands',
        'subcategories', 'categories', 'addresses', 'newsletter_subscribers', 'hero_slides', 'editorial_posts', 'social_posts', 'users'];

    private const CATS = [
        ['makeup', 'Maquillage', 'Makeup', 'مكياج'], ['skincare', 'Soins visage', 'Skincare', 'العناية بالبشرة'], ['fragrance', 'Parfums', 'Fragrance', 'عطور'],
        ['hair', 'Cheveux', 'Hair', 'الشعر'], ['body', 'Corps & bain', 'Body & bath', 'الجسم والاستحمام'], ['tools', 'Accessoires', 'Tools', 'إكسسوارات'],
    ];
    private const BRANDS = ['MAC Cosmetics', 'Rare Beauty', 'Laura Mercier', 'Urban Decay', 'Fenty Beauty', 'KVD Beauty', 'Too Faced', 'Dior', 'CeraVe', 'Garnier',
        'Charlotte Tilbury', 'Huda Beauty', 'The Ordinary', 'Olaplex', 'Maybelline', 'La Roche-Posay'];
    private const FIRST = ['Amel', 'Sarra', 'Lina', 'Yasmine', 'Nadia', 'Imene', 'Ines', 'Meriem', 'Rania', 'Hiba', 'Samira', 'Khadija', 'Salma', 'Asma', 'Dalila', 'Farah', 'Nour', 'Wafa', 'Sonia', 'Katia'];
    private const LAST = ['Bensalem', 'Mansouri', 'Kaci', 'Taleb', 'Hamidi', 'Rahmani', 'Boudiaf', 'Cherif', 'Slimani', 'Haddad', 'Ziani', 'Mebarki', 'Saidi', 'Benali', 'Messaoudi', 'Belkacem', 'Brahimi', 'Larbi'];
    private const REGIONS = [
        'DZ' => ['Alger', 'Oran', 'Constantine', 'Annaba', 'Blida', 'Sétif', 'Tizi Ouzou', 'Béjaïa', 'Batna', 'Tlemcen', 'Biskra', 'Mostaganem', 'Médéa', 'Boumerdès', 'Tipaza'],
        'TN' => ['Tunis', 'Ariana', 'Ben Arous', 'Manouba', 'Sfax', 'Sousse', 'Monastir', 'Nabeul', 'Bizerte', 'Gabès', 'Kairouan', 'Médenine'],
    ];

    public function __construct(private Connection $db, private Settings $settings) {}

    private static function dt(\DateTimeInterface $d): string
    {
        return $d->format('Y-m-d H:i:s');
    }

    /** @return array<string,int> */
    public function run(): array
    {
        $db = $this->db;
        $db->executeStatement('SET FOREIGN_KEY_CHECKS = 0');
        foreach (self::TABLES as $t) $db->executeStatement("TRUNCATE TABLE `$t`");
        $db->executeStatement('SET FOREIGN_KEY_CHECKS = 1');
        $utc = new \DateTimeZone('UTC');
        $today = new \DateTimeImmutable('today 12:00', $utc);
        $now = self::dt(new \DateTimeImmutable('now', $utc));

        foreach (Settings::DEFAULTS as $k => $v) $db->insert('settings', ['setting_key' => $k, 'setting_value' => is_bool($v) ? ($v ? '1' : '0') : (string) $v]);

        // --- Comptes (mots de passe hachés bcrypt) ---
        $users = [
            [1, 'Super Admin', 'superadmin@baia.local', 'Super@123', 'superadmin', '0550000001'],
            [2, 'Administrateur BAIA', 'admin@baia.local', 'Admin@123', 'admin', '0550000002'],
            [3, 'Gestionnaire commandes', 'manager@baia.local', 'Manager@123', 'manager', '0550000003'],
            [4, 'Amel Bensalem', 'client@baia.local', 'Client@123', 'customer', '0661112233'],
        ];
        foreach ($users as [$id, $name, $email, $pw, $role, $phone]) {
            $db->insert('users', ['id' => $id, 'name' => $name, 'email' => $email, 'password_hash' => Accounts::hash($pw), 'phone' => $phone, 'role' => $role,
                'preferred_lang' => 'fr', 'country' => 'DZ', 'newsletter_opt_in' => 0, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
        }

        // --- Catalogue ---
        foreach (self::CATS as $i => [$k, $fr, $en, $ar]) $db->insert('categories', ['id' => $i + 1, 'slug' => $k, 'name_fr' => $fr, 'name_en' => $en, 'name_ar' => $ar, 'image' => "/img/cat-$k.svg", 'sort_order' => $i + 1, 'is_active' => 1]);
        $catId = array_flip(array_column(self::CATS, 0));
        foreach (self::BRANDS as $i => $name) {
            $db->insert('brands', ['id' => $i + 1, 'slug' => trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-'), 'name' => $name, 'image' => '/img/brand-' . ($i + 1) . '.svg',
                'is_brand_of_month' => $i === 4 ? 1 : 0, 'is_active' => 1, 'created_at' => $now]);
        }
        $desc = ['fr' => 'Un produit signature de la marque, plébiscité pour sa qualité et sa tenue. Formule confortable adaptée à un usage quotidien.',
            'en' => 'A signature product from the brand, loved for its quality and wear. Comfortable formula for everyday use.',
            'ar' => 'منتج مميز من العلامة، محبوب لجودته وثباته. تركيبة مريحة للاستعمال اليومي.'];
        $how = ['fr' => 'Appliquer selon vos besoins. Pour de meilleurs résultats, associer aux produits de la routine.', 'en' => 'Apply as needed. For best results, pair with the routine products.', 'ar' => 'يُستعمل حسب الحاجة. للحصول على أفضل النتائج، ادمجيه مع منتجات الروتين.'];
        // [id, brand, name, cat, price, old, stock, badge, new, rating, reviews, views, sold, shades, sizes]
        $P = [
            [1, 1, 'Matte Lipstick', 'makeup', 4500, null, 24, null, 0, 4.8, 312, 5400, 410, [['Ruby Woo', '#b3121f'], ['Velvet Teddy', '#b7716a'], ['Chili', '#a8352b'], ['Mehr', '#c06b78']], []],
            [2, 2, 'Soft Pinch Liquid Blush', 'makeup', 5200, null, 8, 'bestSeller', 0, 4.9, 540, 7600, 530, [['Joy', '#f08a78'], ['Hope', '#e9a39a'], ['Grace', '#d97a8e']], []],
            [3, 3, 'Translucent Powder', 'makeup', 3800, null, 40, null, 0, 4.7, 201, 3100, 220, [], [['Travel 9g', 3800], ['Full 29g', 9800]]],
            [4, 4, 'Naked Palette 3', 'makeup', 8900, null, 15, 'new', 1, 4.9, 689, 9800, 640, [], []],
            [5, 5, "Pro Filt'r Foundation", 'makeup', 7200, null, 3, null, 0, 4.6, 455, 8200, 380, [['120', '#f1d2b4'], ['240', '#e0b48d'], ['330', '#c58f65'], ['450', '#9c6a46'], ['490', '#6e4631']], []],
            [6, 6, 'Tattoo Liner', 'makeup', 4100, null, 60, null, 0, 4.5, 144, 2400, 190, [], []],
            [7, 7, 'Better Than Sex Mascara', 'makeup', 5500, null, 33, 'bestSeller', 0, 4.7, 760, 6900, 580, [], []],
            [8, 8, 'Sauvage Eau de Parfum', 'fragrance', 21500, null, 12, null, 0, 4.9, 233, 6100, 170, [], [['60 ml', 21500], ['100 ml', 28900], ['200 ml', 39900]]],
            [9, 9, 'Moisturizing Cream', 'skincare', 3900, null, 70, null, 0, 4.8, 920, 7300, 810, [], [['177 ml', 3900], ['454 ml', 6900]]],
            [10, 10, 'Hydra Bomb Sheet Mask', 'skincare', 450, null, 200, null, 0, 4.4, 310, 2600, 960, [], []],
            [11, 11, 'Pillow Talk Lipstick', 'makeup', 6200, 7400, 18, 'sale', 0, 4.9, 880, 9100, 700, [['Pillow Talk', '#c77c86'], ['Pillow Talk Medium', '#b4545f']], []],
            [12, 12, 'Lip Contour Pencil', 'makeup', 3200, null, 45, null, 0, 4.6, 205, 2800, 260, [['Bombshell', '#a05a5e'], ['Very Vanilla', '#c99a84']], []],
            [13, 13, 'Niacinamide 10% + Zinc 1%', 'skincare', 2900, null, 90, 'bestSeller', 0, 4.7, 1220, 11000, 1100, [], [['30 ml', 2900], ['60 ml', 4900]]],
            [14, 14, 'No.3 Hair Perfector', 'hair', 7800, null, 0, null, 0, 4.8, 530, 4200, 340, [], [['100 ml', 7800], ['250 ml', 14500]]],
            [15, 15, 'Sky High Mascara', 'makeup', 2800, null, 120, 'new', 1, 4.5, 640, 5200, 770, [], []],
            [16, 16, 'Anthelios UV Sunscreen SPF50', 'body', 4600, null, 55, null, 0, 4.8, 410, 3900, 450, [], [['50 ml', 4600], ['100 ml', 7200]]],
        ];
        foreach ($P as [$id, $b, $name, $cat, $price, $old, $stock, $badge, $new, $rating, $rev, $views, $sold, $shades, $sizes]) {
            $db->insert('products', ['id' => $id, 'brand_id' => $b, 'category_id' => $catId[$cat] + 1, 'sku' => sprintf('BAIA-%04d', $id), 'slug' => trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-'),
                'name' => $name, 'description_fr' => $desc['fr'], 'description_en' => $desc['en'], 'description_ar' => $desc['ar'], 'how_to_fr' => $how['fr'], 'how_to_en' => $how['en'], 'how_to_ar' => $how['ar'],
                'price' => $price, 'old_price' => $old, 'stock' => $stock, 'badge' => $badge, 'is_new' => $new, 'is_active' => 1, 'rating_avg' => $rating, 'reviews_count' => $rev,
                'views_count' => $views, 'sold_count' => $sold, 'created_at' => '2026-01-15 09:00:00', 'updated_at' => $now]);
            $db->insert('product_images', ['product_id' => $id, 'url' => sprintf('/img/p%02d.svg', $id), 'alt' => $name, 'sort_order' => 0, 'is_main' => 1]);
            foreach ($shades as $i => [$n, $c]) $db->insert('product_shades', ['product_id' => $id, 'name' => $n, 'color_hex' => $c, 'sort_order' => $i]);
            foreach ($sizes as $i => [$l, $pr]) $db->insert('product_sizes', ['product_id' => $id, 'label' => $l, 'price' => $pr, 'sort_order' => $i]);
        }
        foreach ([['Dior Sauvage', 'Eau de parfum · 1ml', '/img/p08.svg'], ['CeraVe Moisturizer', 'Daily lotion · 5ml', '/img/p09.svg'], ['Garnier Hydra Bomb', 'Sheet mask · 1pc', '/img/p10.svg']] as $s) {
            $db->insert('samples', ['name' => $s[0], 'note' => $s[1], 'image' => $s[2], 'stock' => 500, 'is_active' => 1]);
        }
        $db->insert('promo_codes', ['code' => 'BAIA10', 'type' => 'percent', 'value' => 10, 'min_order' => 0, 'first_order_only' => 0, 'is_active' => 1]);
        $db->insert('promo_codes', ['code' => 'FREESHIP', 'type' => 'fixed', 'value' => 600, 'min_order' => 5000, 'max_uses' => 500, 'first_order_only' => 0, 'ends_at' => '2026-12-31 00:00:00', 'is_active' => 1]);
        $db->insert('shipping_zones', ['country' => 'DZ', 'mode' => 'free_from', 'fee' => 600, 'free_threshold' => 15000, 'delivery_days_min' => 2, 'delivery_days_max' => 4, 'is_active' => 1]);
        Wilayas::seed($db);
        Content::seed($db);
        $db->insert('shipping_zones', ['country' => 'TN', 'mode' => 'free_from', 'fee' => 900, 'free_threshold' => 20000, 'delivery_days_min' => 3, 'delivery_days_max' => 6, 'is_active' => 1]);

        $hero = [
            ['/img/hero-1.svg', '/c/makeup', ['Votre beauté, notre signature', 'Your beauty, our signature', 'جمالك، توقيعنا'], ['Maquillage des plus grandes marques, livré chez vous.', 'Makeup from the biggest brands, delivered to your door.', 'مكياج من أكبر العلامات، يصلك إلى باب بيتك.'], ['Découvrir le maquillage', 'Discover makeup', 'اكتشفي المكياج']],
            ['/img/hero-2.svg', '/c/fragrance', ["Parfums d'exception", 'Exceptional fragrances', 'عطور استثنائية'], ['Les fragrances iconiques à portée de main.', 'Iconic scents within reach.', 'أشهر العطور بين يديك.'], ['Voir les parfums', 'Shop fragrance', 'تسوقي العطور']],
            ['/img/hero-3.svg', '/new', ['Les nouveautés BAIA', 'BAIA new arrivals', 'جديد BAIA'], ['Les dernières tendances, fraîchement arrivées.', 'The latest trends, freshly landed.', 'أحدث الصيحات وصلت للتو.'], ['Voir les nouveautés', "See what's new", 'شاهدي الجديد']],
        ];
        foreach ($hero as $i => [$img, $to, $t, $x, $c]) $db->insert('hero_slides', ['image' => $img, 'link' => $to, 'title_fr' => $t[0], 'title_en' => $t[1], 'title_ar' => $t[2], 'text_fr' => $x[0], 'text_en' => $x[1], 'text_ar' => $x[2], 'cta_fr' => $c[0], 'cta_en' => $c[1], 'cta_ar' => $c[2], 'video' => $i === 0 ? '/video/hero-demo.webm' : null, 'sort_order' => $i + 1, 'is_active' => 1]);

        $posts = [
            ['rouge-a-levres-parfait', '/img/editorial-1.svg', '2026-10-20', ['Le rouge à lèvres parfait selon votre teint', 'The perfect red lipstick for your skin tone', 'أحمر الشفاه المثالي حسب لون بشرتك'],
                ['Nos experts BAIA vous guident pour trouver votre rouge signature.', 'Our BAIA experts help you find your signature red.', 'خبراء BAIA يساعدونك في إيجاد أحمرك المميز.'],
                ['Un rouge à lèvres bien choisi transforme un look. Pour les teints clairs, privilégiez les rouges bleutés ; pour les teints dorés, les rouges orangés ; pour les peaux foncées, les rouges profonds et baies. Testez toujours sur la pulpe du doigt avant de choisir.', 'A well-chosen lipstick transforms a look. Fair skin loves blue-based reds; golden skin suits orange reds; deeper skin shines in rich berry reds. Always swatch on your fingertip first.', 'أحمر الشفاه المناسب يغيّر الإطلالة بالكامل. البشرة الفاتحة تناسبها الدرجات الباردة، والذهبية الدرجات البرتقالية، والداكنة الدرجات العميقة. جرّبيه دائماً على طرف إصبعك أولاً.']],
            ['routine-soin-4-etapes', '/img/editorial-2.svg', '2026-10-12', ['Routine soin en 4 étapes', 'A 4-step skincare routine', 'روتين عناية من 4 خطوات'],
                ['Nettoyer, traiter, hydrater, protéger : l’essentiel pour une peau éclatante.', 'Cleanse, treat, moisturise, protect: the essentials for glowing skin.', 'نظّفي، عالجي، رطّبي، احمي: الأساس لبشرة مشرقة.'],
                ['Le matin : nettoyant doux, sérum à la niacinamide, crème hydratante puis SPF 50. Le soir : démaquillage, nettoyant, sérum et crème. La régularité compte plus que le nombre de produits.', 'Morning: gentle cleanser, niacinamide serum, moisturiser then SPF 50. Evening: remove makeup, cleanse, serum and cream. Consistency matters more than the number of products.', 'الصباح: غسول لطيف، سيروم النياسيناميد، مرطّب ثم واقٍ من الشمس. المساء: إزالة المكياج، تنظيف، سيروم وكريم. الانتظام أهم من عدد المنتجات.']],
            ['tendances-maquillage-saison', '/img/editorial-3.svg', '2026-09-30', ['Tendances maquillage de la saison', 'This season’s makeup trends', 'اتجاهات المكياج لهذا الموسم'],
                ['Blush liquide, yeux nude et lèvres glossy : ce qu’on adopte.', 'Liquid blush, nude eyes and glossy lips: what we are loving.', 'أحمر خدود سائل وعيون نيود وشفاه لامعة: ما نعشقه.'],
                ['Le blush liquide apporte un effet bonne mine naturel. Les palettes nudes se portent en un geste, et les lèvres glossy reviennent en force avec des finis miroir.', 'Liquid blush gives a natural glow. Nude palettes are an easy one-swipe look, and glossy lips return with mirror finishes.', 'أحمر الخدود السائل يمنح إشراقة طبيعية. بالتات النيود سهلة الاستخدام، والشفاه اللامعة تعود بقوة.']],
        ];
        foreach ($posts as [$slug, $img, $date, $t, $e, $b]) $db->insert('editorial_posts', ['slug' => $slug, 'image' => $img, 'title_fr' => $t[0], 'title_en' => $t[1], 'title_ar' => $t[2], 'excerpt_fr' => $e[0], 'excerpt_en' => $e[1], 'excerpt_ar' => $e[2],
            'body_fr' => $b[0], 'body_en' => $b[1], 'body_ar' => $b[2], 'is_published' => 1, 'published_at' => $date . ' 09:00:00']);
        foreach ([['instagram', '@amel.beauty', 'https://www.instagram.com/'], ['tiktok', '@sarra.glow', 'https://www.tiktok.com/'], ['instagram', '@lina.makeup', 'https://www.instagram.com/'], ['tiktok', '@yasmine.skin', 'https://www.tiktok.com/']] as $i => [$pl, $h, $u]) {
            $db->insert('social_posts', ['platform' => $pl, 'handle' => $h, 'image' => '/img/social-' . ($i + 1) . '.svg', 'url' => $u, 'sort_order' => $i + 1, 'is_active' => 1]);
        }

        // --- Abonnés ---
        mt_srand(77);
        for ($i = 0; $i < 64; $i++) {
            $d = $today->modify('-' . mt_rand(0, 140) . ' days');
            $db->insert('newsletter_subscribers', ['email' => strtolower(self::FIRST[mt_rand(0, 19)] . '.' . self::LAST[mt_rand(0, 17)]) . $i . '@mail.com', 'source' => ['popup', 'popup', 'popup', 'footer', 'checkout', 'account'][mt_rand(0, 5)],
                'lang' => ['fr', 'fr', 'fr', 'ar', 'en'][mt_rand(0, 4)], 'promo_code_sent' => 'BAIA10', 'subscribed_at' => self::dt($d), 'unsubscribed_at' => mt_rand(1, 100) <= 7 ? self::dt($d->modify('+3 days')) : null]);
        }
        $db->insert('campaigns', ['subject' => 'Bienvenue chez BAIA : -10 % sur votre 1ère commande', 'body' => 'Découvrez nos nouveautés et profitez de votre code BAIA10.', 'segment' => 'Toutes langues · toutes sources',
            'recipients' => 58, 'sent_by' => 2, 'sent_at' => self::dt($today->modify('-20 days'))]);

        $db->update('products', ['video' => '/video/product-demo.webm'], ['id' => 2]);
        $this->seedReviews($today, $P);
        $this->seedSearches($today);
        $ordersN = $this->seedOrders($today, $P);
        $traffic = $this->seedTraffic($today);
        return ['users' => 4, 'products' => count($P), 'orders' => $ordersN, 'sessions' => $traffic['sessions'], 'page_views' => $traffic['views']];
    }

    /** Avis clients : majoritairement approuvés, quelques-uns en attente de modération. Note moyenne recalculée sur les avis approuvés. */
    private function seedReviews(\DateTimeImmutable $today, array $P): void
    {
        $db = $this->db;
        $texts = [
            'fr' => ['Produit magnifique, tenue incroyable toute la journée !', 'Très bon rapport qualité/prix, livraison rapide.', 'Je rachète à chaque fois, la teinte est parfaite.', 'Texture agréable, je recommande vivement.', 'Conforme à la description, produit authentique.', 'Un coup de cœur, ma peau est transformée.', 'Emballage soigné et produit de qualité.', 'Un peu cher mais le résultat est vraiment là.'],
            'en' => ['Beautiful product, amazing all-day wear!', 'Great value, fast delivery.', 'I rebuy every time, the shade is perfect.', 'Lovely texture, highly recommended.', 'Exactly as described, authentic product.'],
            'ar' => ['منتج رائع وثبات مذهل طوال اليوم!', 'جودة ممتازة مقابل السعر وتوصيل سريع.', 'أعيد شراءه دائماً، الدرجة مثالية.', 'ملمس رائع، أنصح به بشدة.'],
        ];
        $titles = ['Coup de cœur', 'Je recommande', 'Parfait', 'Très satisfaite', 'Bon produit', null, null];
        mt_srand(4242);
        foreach ($P as $p) {
            $n = mt_rand(6, 22);
            $target = (float) $p[9];
            for ($i = 0; $i < $n; $i++) {
                $r = mt_rand(0, 99) / 100;
                $rating = (int) max(1, min(5, round($target + ($r < 0.15 ? -2 : ($r < 0.4 ? -1 : ($r < 0.8 ? 0.4 : 0.6))))));
                $lang = ['fr', 'fr', 'fr', 'en', 'ar'][mt_rand(0, 4)];
                $pool = $texts[$lang];
                $name = self::FIRST[mt_rand(0, 19)] . ' ' . mb_substr(self::LAST[mt_rand(0, 17)], 0, 1) . '.';
                $roll = mt_rand(1, 100);
                $db->insert('reviews', ['product_id' => $p[0], 'user_id' => null, 'author_name' => $name, 'rating' => $rating, 'title' => $titles[mt_rand(0, 6)], 'comment' => $pool[mt_rand(0, count($pool) - 1)],
                    'lang' => $lang, 'verified' => mt_rand(1, 100) <= 60 ? 1 : 0, 'status' => $roll <= 94 ? 'approved' : ($roll <= 98 ? 'pending' : 'rejected'),
                    'created_at' => self::dt($today->modify('-' . mt_rand(1, 140) . ' days')->setTime(mt_rand(8, 22), mt_rand(0, 59)))]);
            }
            $row = $db->fetchAssociative("SELECT COUNT(*) n, AVG(rating) a FROM reviews WHERE product_id = ? AND status = 'approved'", [$p[0]]);
            $db->update('products', ['rating_avg' => round((float) ($row['a'] ?? 0), 1), 'reviews_count' => (int) ($row['n'] ?? 0)], ['id' => $p[0]]);
        }
    }

    /** Recherches des visiteurs : mots-clés populaires + quelques recherches sans résultat (produits que la boutique ne vend pas encore). */
    private function seedSearches(\DateTimeImmutable $today): void
    {
        $db = $this->db;
        // [mot-clé, résultats, poids]
        $terms = [['rouge à lèvres', 3, 14], ['mascara', 2, 12], ['fond de teint', 1, 11], ['parfum', 1, 9], ['sérum', 1, 8], ['crème hydratante', 1, 8], ['palette', 1, 7], ['blush', 1, 7],
            ['dior', 1, 6], ['fenty', 1, 5], ['spf', 1, 5], ['maquillage', 12, 6], ['eyeliner', 1, 4], ['niacinamide', 1, 5], ['cheveux', 1, 3],
            ['vernis à ongles', 0, 6], ['lip gloss', 0, 5], ['shampoing', 0, 5], ['huile de cheveux', 0, 3], ['rimmel', 0, 3], ['gel douche', 0, 2], ['coffret cadeau', 0, 4]];
        $sum = array_sum(array_column($terms, 2));
        $rows = [];
        $flush = function () use ($db, &$rows): void {
            if (!$rows) return;
            $db->executeStatement('INSERT INTO search_logs (query, results_count, lang, created_at) VALUES ' . implode(',', array_fill(0, count($rows), '(?,?,?,?)')), array_merge(...$rows));
            $rows = [];
        };
        for ($back = 120; $back >= 0; $back--) {
            $d = $today->modify("-$back days");
            mt_srand(crc32('search' . $d->format('Y-m-d')));
            $n = mt_rand(8, 38);
            for ($i = 0; $i < $n; $i++) {
                $x = mt_rand(0, $sum - 1);
                foreach ($terms as $t) { $x -= $t[2]; if ($x < 0) break; }
                $rows[] = [$t[0], $t[1], ['fr', 'fr', 'fr', 'ar', 'en'][mt_rand(0, 4)], self::dt($d->setTime(mt_rand(7, 23), mt_rand(0, 59)))];
                if (count($rows) >= 800) $flush();
            }
        }
        $flush();
    }

    private function seedOrders(\DateTimeImmutable $today, array $P): int
    {
        $db = $this->db;
        $set = $this->settings->all();
        $zones = [
            ['country' => 'DZ', 'mode' => 'free_from', 'fee' => 600, 'threshold' => 15000, 'daysMin' => 2, 'daysMax' => 4, 'active' => true],
            ['country' => 'TN', 'mode' => 'free_from', 'fee' => 900, 'threshold' => 20000, 'daysMin' => 3, 'daysMax' => 6, 'active' => true],
        ];
        $promo = ['id' => 1, 'code' => 'BAIA10', 'type' => 'percent', 'value' => 10.0, 'minOrder' => 0.0, 'maxUses' => null, 'used' => 0, 'firstOrderOnly' => false, 'start' => null, 'end' => null, 'active' => true];
        $weights = array_map(fn ($p) => $p[12] + 50, $P);
        $totalW = array_sum($weights);
        $n = 0;
        $promoUsed = 0;
        $db->beginTransaction();
        for ($back = 150; $back >= 0; $back--) {
            $d = $today->modify("-$back days");
            mt_srand(crc32('orders' . $d->format('Y-m-d')));
            $growth = 0.55 + ((150 - $back) / 150) * 0.9;
            $dow = (int) $d->format('w');
            $wk = ($dow === 5 || $dow === 4) ? 1.25 : ($dow === 2 ? 0.85 : 1.0);
            $count = max(0, (int) round((4 + mt_rand(0, 1000) / 250) * $growth * $wk));
            for ($k = 0; $k < $count; $k++) {
                $items = [];
                $nItems = mt_rand(1, 3);
                for ($j = 0; $j < $nItems; $j++) {
                    $x = mt_rand(0, $totalW - 1);
                    $idx = 0;
                    while ($x >= $weights[$idx]) { $x -= $weights[$idx]; $idx++; }
                    $p = $P[$idx];
                    foreach ($items as $it) if ($it['pid'] === $p[0]) continue 2;
                    $size = $p[14] ? $p[14][mt_rand(0, count($p[14]) - 1)] : null;
                    $shade = $p[13] ? $p[13][mt_rand(0, count($p[13]) - 1)] : null;
                    $items[] = ['pid' => $p[0], 'name' => $p[2], 'brand' => self::BRANDS[$p[1] - 1], 'shade' => $shade[0] ?? null, 'size' => $size[0] ?? null, 'price' => (float) ($size ? $size[1] : $p[4]), 'qty' => mt_rand(1, 100) <= 18 ? 2 : 1];
                }
                $subtotal = Pricing::round(array_sum(array_map(fn ($i) => $i['price'] * $i['qty'], $items)));
                $disc = 0.0;
                $code = null;
                if (mt_rand(1, 100) <= 14) { $r = Pricing::evalPromo($promo, $subtotal, false, $d); if ($r['ok']) { $disc = $r['discount']; $code = 'BAIA10'; $promoUsed++; } }
                $country = mt_rand(1, 100) <= 86 ? 'DZ' : 'TN';
                $ship = Pricing::shipping($zones, $set, $country, $subtotal - $disc);
                $total = Pricing::round($subtotal - $disc + $ship['fee']);
                $s = mt_rand(0, 99) / 100;
                if ($back > 10) $status = $s < 0.8 ? 'delivered' : ($s < 0.89 ? 'cancelled' : ($s < 0.94 ? 'returned' : 'delivered'));
                elseif ($back > 3) $status = $s < 0.55 ? 'delivered' : ($s < 0.9 ? 'shipped' : ($s < 0.95 ? 'cancelled' : 'confirmed'));
                else $status = $s < 0.4 ? 'pending' : ($s < 0.75 ? 'confirmed' : ($s < 0.95 ? 'shipped' : 'cancelled'));
                $at = $d->setTime(8 + mt_rand(0, 12), mt_rand(0, 59));
                $name = self::FIRST[mt_rand(0, 19)] . ' ' . self::LAST[mt_rand(0, 17)];
                $region = self::REGIONS[$country][mt_rand(0, count(self::REGIONS[$country]) - 1)];
                $email = mt_rand(0, 1) ? strtolower(str_replace(' ', '.', $name)) . '@mail.com' : null;
                $db->insert('orders', [
                    'order_number' => 'TMP' . $n, 'customer_name' => $name, 'phone' => '0' . [5, 6, 7][mt_rand(0, 2)] . str_pad((string) mt_rand(0, 99999999), 8, '0', STR_PAD_LEFT), 'email' => $email,
                    'country' => $country, 'region' => $region, 'address' => mt_rand(1, 120) . ' rue ' . self::LAST[mt_rand(0, 17)] . ', ' . $region,
                    'subtotal' => $subtotal, 'discount' => $disc, 'shipping_fee' => $ship['fee'], 'tax' => Pricing::vat($total, 19), 'total' => $total, 'currency' => 'DZD', 'promo_code' => $code,
                    'public_token' => bin2hex(random_bytes(16)), 'payment_method' => 'cod', 'payment_status' => $status === 'delivered' ? 'paid' : 'unpaid', 'status' => $status,
                    'created_at' => self::dt($at), 'updated_at' => self::dt($at),
                ]);
                $id = (int) $db->lastInsertId();
                $db->update('orders', ['order_number' => 'BA-' . (1000 + $id)], ['id' => $id]);
                foreach ($items as $i) $db->insert('order_items', ['order_id' => $id, 'product_id' => $i['pid'], 'product_name' => $i['name'], 'brand_name' => $i['brand'], 'shade' => $i['shade'], 'size' => $i['size'],
                    'unit_price' => $i['price'], 'qty' => $i['qty'], 'line_total' => $i['price'] * $i['qty']]);
                $db->insert('order_status_history', ['order_id' => $id, 'status' => 'pending', 'note' => 'Commande reçue', 'changed_by' => null, 'created_at' => self::dt($at)]);
                if ($status !== 'pending') $db->insert('order_status_history', ['order_id' => $id, 'status' => $status, 'note' => null, 'changed_by' => 2, 'created_at' => self::dt($at->modify('+' . mt_rand(2, 22) . ' hours'))]);
                $n++;
            }
        }
        $db->executeStatement('UPDATE promo_codes SET used_count = ? WHERE code = ?', [$promoUsed, 'BAIA10']);
        $db->commit();
        return $n;
    }

    /** @return array{sessions:int,views:int} */
    private function seedTraffic(\DateTimeImmutable $today): array
    {
        $db = $this->db;
        $perDay = [];
        foreach ($db->fetchAllAssociative('SELECT DATE(created_at) d, COUNT(*) n FROM orders GROUP BY d') as $r) $perDay[$r['d']] = (int) $r['n'];
        $prods = $db->fetchAllAssociative('SELECT id, views_count FROM products');
        $wsum = array_sum(array_map(fn ($p) => $p['views_count'] + 200, $prods));
        $pickProduct = function () use ($prods, $wsum): int {
            $x = mt_rand(0, $wsum - 1);
            foreach ($prods as $p) { $x -= $p['views_count'] + 200; if ($x < 0) return (int) $p['id']; }
            return (int) $prods[0]['id'];
        };
        $sid = 0;
        $views = 0;
        $visitors = [];
        $flush = function (string $table, array $cols, array &$rows) use ($db): void {
            if (!$rows) return;
            $ph = '(' . implode(',', array_fill(0, count($cols), '?')) . ')';
            $db->executeStatement("INSERT INTO $table (" . implode(',', $cols) . ') VALUES ' . implode(',', array_fill(0, count($rows), $ph)), array_merge(...$rows));
            $rows = [];
        };
        $db->beginTransaction();
        for ($back = 120; $back >= 0; $back--) {
            $d = $today->modify("-$back days");
            $key = $d->format('Y-m-d');
            mt_srand(crc32('traffic' . $key));
            $orders = $perDay[$key] ?? 0;
            $conv = 0.026 + mt_rand(0, 200) / 10000;
            $sessions = max((int) round($orders / $conv), 55 + mt_rand(0, 70));
            $sRows = $vRows = $fRows = [];
            $daySessions = [];
            for ($i = 0; $i < $sessions; $i++) {
                $sid++;
                $new = !$visitors || mt_rand(1, 100) <= 55;
                $vk = $new ? 'v' . bin2hex(random_bytes(6)) : $visitors[mt_rand(0, count($visitors) - 1)];
                if ($new) { $visitors[] = $vk; if (count($visitors) > 6000) array_splice($visitors, 0, 2000); }
                $r = mt_rand(1, 100);
                $country = $r <= 78 ? 'DZ' : ($r <= 90 ? 'TN' : ($r <= 96 ? 'FR' : null));
                $r = mt_rand(1, 100);
                $device = $r <= 66 ? 'mobile' : ($r <= 71 ? 'tablet' : 'desktop');
                $at = $d->setTime(mt_rand(7, 23), mt_rand(0, 59), mt_rand(0, 59));
                $sRows[] = [$sid, 's' . $sid . bin2hex(random_bytes(4)), $vk, null, '127.0.0.' . mt_rand(1, 254), $country, $device, self::dt($at), self::dt($at)];
                $daySessions[] = $sid;
                $nv = 1 + mt_rand(0, 5);
                for ($v = 0; $v < $nv; $v++) {
                    $isProd = mt_rand(1, 100) <= 55;
                    $pid = $isProd ? $pickProduct() : null;
                    $vRows[] = [$sid, $pid, $isProd ? "/p/$pid" : ['/', '/shop', '/cart', '/new'][mt_rand(0, 3)], self::dt($at->modify('+' . ($v * 40) . ' seconds'))];
                    $views++;
                }
                if (count($sRows) >= 1000) { $flush('sessions', ['id', 'session_key', 'visitor_key', 'user_id', 'ip_address', 'country', 'device', 'started_at', 'last_seen_at'], $sRows); $flush('page_views', ['session_id', 'product_id', 'url', 'viewed_at'], $vRows); }
            }
            $flush('sessions', ['id', 'session_key', 'visitor_key', 'user_id', 'ip_address', 'country', 'device', 'started_at', 'last_seen_at'], $sRows);
            $flush('page_views', ['session_id', 'product_id', 'url', 'viewed_at'], $vRows);
            $cart = max($orders, (int) round($sessions * (0.09 + mt_rand(0, 40) / 1000)));
            $checkout = max($orders, (int) round($cart * (0.42 + mt_rand(0, 100) / 1000)));
            $mk = function (string $step, int $n) use (&$fRows, $daySessions, $d): void {
                for ($i = 0; $i < $n; $i++) $fRows[] = [$daySessions[mt_rand(0, count($daySessions) - 1)], $step, $d->setTime(mt_rand(7, 23), mt_rand(0, 59))->format('Y-m-d H:i:s')];
            };
            $mk('add_to_cart', $cart);
            $mk('begin_checkout', $checkout);
            $mk('purchase', $orders);
            foreach (array_chunk($fRows, 1000) as $chunk) $flush('funnel_events', ['session_id', 'step', 'created_at'], $chunk);
            $fRows = [];
        }
        $db->commit();
        return ['sessions' => $sid, 'views' => $views];
    }
}
