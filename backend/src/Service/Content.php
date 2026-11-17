<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Contenu de départ des pages À propos / Contact / FAQ (textes provisoires à remplacer depuis le back-office). */
final class Content
{
    public static function seed(Connection $db): int
    {
        $n = 0;
        $pages = [
            ['about', ['À propos de BAÏA BEAUTY', 'About BAÏA BEAUTY', 'من نحن — بايا بيوتي'],
                ["Origines\nNotre expertise vient de Concorde Duty Free, à Paris, depuis 2012, au contact de maisons telles que Chanel, Dior et Hermès. BAÏA est la passerelle de confiance vers l'Algérie et la Tunisie.\n\nFondateurs\nSabrina, 34 ans, make-up artist et formatrice experte, et Mourad, 32 ans, spécialiste du retail beauté, ont fondé BAÏA BEAUTY.\n\nVision et mission\nNotre vision : devenir la référence beauté en Afrique du Nord. Notre mission : démocratiser la beauté haut de gamme.\n\nValeurs\nBeauté arabe · Expertise · Confiance et authenticité · Inclusivité · Modernité",
                    "Origins\nOur expertise comes from Concorde Duty Free in Paris, since 2012, working alongside houses such as Chanel, Dior and Hermès. BAÏA is the trusted bridge to Algeria and Tunisia.\n\nFounders\nSabrina, 34, make-up artist and expert trainer, and Mourad, 32, beauty retail specialist, founded BAÏA BEAUTY.\n\nVision and mission\nOur vision: to become the beauty reference in North Africa. Our mission: to make high-end beauty accessible.\n\nValues\nArab beauty · Expertise · Trust and authenticity · Inclusivity · Modernity",
                    "الأصول\nخبرتنا مستمدة من Concorde Duty Free في باريس منذ 2012، بالتعاون مع دور مثل شانيل وديور وهيرميس. بايا هي الجسر الموثوق نحو الجزائر وتونس.\n\nالمؤسسان\nسابرينا، 34 سنة، خبيرة مكياج ومدرّبة، ومراد، 32 سنة، مختص في تجارة التجزئة للجمال، أسّسا بايا بيوتي.\n\nالرؤية والمهمة\nرؤيتنا: أن نصبح المرجع في الجمال بشمال إفريقيا. مهمتنا: إتاحة الجمال الراقي للجميع.\n\nالقيم\nالجمال العربي · الخبرة · الثقة والأصالة · الشمولية · العصرية"]],
            ['contact', ['Contactez-nous', 'Contact us', 'اتصلي بنا'],
                ["Une question sur une teinte ? Besoin d'un conseil soin ou d'aide pour votre commande ? L'équipe BAÏA est à votre écoute.",
                    "A question about a shade? Need skincare advice or help with your order? The BAÏA team is here for you.",
                    "هل لديك سؤال عن لون؟ تحتاجين نصيحة للعناية أو مساعدة في طلبك؟ فريق بايا في خدمتك."
                ]],
        ];
        foreach ($pages as [$slug, $t, $b]) {
            if ($db->fetchOne('SELECT id FROM cms_pages WHERE slug = ?', [$slug])) continue;
            $db->insert('cms_pages', ['slug' => $slug, 'title_fr' => $t[0], 'title_en' => $t[1], 'title_ar' => $t[2], 'body_fr' => $b[0], 'body_en' => $b[1], 'body_ar' => $b[2], 'is_published' => 1]);
            $n++;
        }
        if ((int) $db->fetchOne('SELECT COUNT(*) FROM faqs') === 0) {
            $faq = [
                [['Comment payer ma commande ?', 'How do I pay for my order?', 'كيف أدفع ثمن طلبي؟'],
                    ["Le paiement se fait à la livraison, en espèces, à la réception de votre colis. Aucun paiement en ligne n'est demandé.", 'Payment is made on delivery, in cash, when you receive your parcel. No online payment is required.', 'الدفع عند الاستلام نقداً عند وصول طردك. لا يُطلب منك أي دفع إلكتروني.']],
                [['Comment suis-je livrée ?', 'How will my order be delivered?', 'كيف يتم توصيل طلبي؟'],
                    ["Vous choisissez à la commande : livraison à domicile ou au bureau de livraison de votre wilaya. Le tarif et le délai dépendent de votre wilaya et s'affichent dans le panier.", "At checkout you choose home delivery or pick-up at your province's delivery office. The fee and delay depend on your province and are shown in the cart.", 'تختارين عند الطلب: التوصيل إلى المنزل أو إلى مكتب التوصيل في ولايتك. يختلف السعر والمدة حسب الولاية ويظهران في السلة.']],
                [['La livraison est-elle gratuite ?', 'Is delivery free?', 'هل التوصيل مجاني؟'],
                    ["La livraison est offerte en Algérie dès 15 000 DZD d'achat.", 'Delivery is free in Algeria for orders from 15,000 DZD.', 'التوصيل مجاني في الجزائر ابتداءً من 15,000 دج.']],
                [['Vos produits sont-ils authentiques ?', 'Are your products authentic?', 'هل منتجاتكم أصلية؟'],
                    ['Oui. Nous sommes distributeur officiel : nos produits sont 100 % certifiés authentiques.', 'Yes. We are an official distributor: our products are 100% certified authentic.', 'نعم. نحن موزّع رسمي: منتجاتنا معتمدة وأصلية 100٪.']],
                [['Puis-je retourner un produit ?', 'Can I return a product?', 'هل يمكنني إرجاع منتج؟'],
                    ["Vous disposez de 7 jours après réception pour nous contacter si un produit ne vous convient pas ou arrive abîmé. Les produits ouverts ou utilisés ne peuvent pas être repris, pour des raisons d'hygiène.", 'You have 7 days after delivery to contact us if a product does not suit you or arrives damaged. Opened or used products cannot be returned for hygiene reasons.', 'لديك 7 أيام بعد الاستلام للتواصل معنا إذا لم يناسبك المنتج أو وصل تالفاً. لا يمكن إرجاع المنتجات المفتوحة أو المستعملة لأسباب صحية.']],
                [['Comment suivre ma commande ?', 'How can I track my order?', 'كيف أتابع طلبي؟'],
                    ['Vous êtes informée à chaque étape de votre commande. Livraison à domicile ou en point relais, dans les 58 wilayas. Vous pouvez aussi suivre vos commandes dans « Mon compte ».', 'You are informed at every step of your order. Home or pick-up point delivery across all 58 wilayas. You can also follow your orders in "My account".', 'نُبلغك في كل مرحلة من طلبك. التوصيل إلى المنزل أو إلى نقطة استلام في الولايات الـ58. يمكنك أيضاً متابعة طلباتك من «حسابي».']],
                [['Comment utiliser mon code promo ?', 'How do I use my promo code?', 'كيف أستعمل كود الخصم؟'],
                    ['Saisissez votre code dans le panier, rubrique « Un code promo ? », puis cliquez sur « Appliquer ». Le code de bienvenue -10 % est valable sur la première commande.', 'Enter your code in the cart under "Have a promo code?" then click "Apply". The -10% welcome code is valid on your first order.', 'أدخلي الكود في السلة ضمن «هل لديك كود خصم؟» ثم اضغطي «تطبيق». كود الترحيب 10٪ صالح للطلب الأول.']],
            ];
            foreach ($faq as $i => [$q, $a]) {
                $db->insert('faqs', ['question_fr' => $q[0], 'question_en' => $q[1], 'question_ar' => $q[2], 'answer_fr' => $a[0], 'answer_en' => $a[1], 'answer_ar' => $a[2], 'sort_order' => $i + 1, 'is_active' => 1]);
                $n++;
            }
        }
        if ((int) $db->fetchOne('SELECT COUNT(*) FROM team_members') === 0) {
            $team = [
                ['Sabrina', ['Co-fondatrice de BAÏA BEAUTY · Make-up artist & formatrice', 'Co-founder of BAÏA BEAUTY · Make-up artist & trainer', 'مؤسِّسة مشاركة في بايا بيوتي · خبيرة مكياج ومدرّبة'],
                    ['34 ans. Make-up artist et formatrice experte, Sabrina met son œil de professionnelle au service de vos choix beauté.', 'Aged 34. A make-up artist and expert trainer, Sabrina puts her professional eye at the service of your beauty choices.', 'تبلغ 34 سنة. خبيرة مكياج ومدرّبة، تضع سابرينا عينها المحترفة في خدمة خياراتك الجمالية.'], '/uploads/team/sabrina.jpg'],
                ['Mourad', ['Co-fondateur de BAÏA BEAUTY · Spécialiste du retail beauté', 'Co-founder of BAÏA BEAUTY · Beauty retail specialist', 'مؤسِّس مشارك في بايا بيوتي · مختص في تجارة التجزئة للجمال'],
                    ['32 ans. Spécialiste du retail beauté, Mourad construit l\'expérience BAÏA, des marques à la livraison.', 'Aged 32. A beauty retail specialist, Mourad builds the BAÏA experience, from the brands to delivery.', 'يبلغ 32 سنة. مختص في تجارة التجزئة للجمال، يبني مراد تجربة بايا من العلامات إلى التوصيل.'], '/uploads/team/mourad.jpg'],
            ];
            foreach ($team as $i => [$nm, $r, $b, $img]) {
                $db->insert('team_members', ['name' => $nm, 'role_fr' => $r[0], 'role_en' => $r[1], 'role_ar' => $r[2], 'bio_fr' => $b[0], 'bio_en' => $b[1], 'bio_ar' => $b[2], 'image' => $img, 'sort_order' => $i + 1, 'is_active' => 1]);
                $n++;
            }
        }
        $n += self::editorial($db);
        return $n;
    }

    /** Rubriques de l'Espace Inspiration (brief client) + slogan sur la première slide. Idempotent. */
    private static function editorial(Connection $db): int
    {
        $n = 0;
        $db->executeStatement("UPDATE editorial_posts SET category = 'tutorial', image = '/brand/hero-2.jpg' WHERE id IN (1, 2) AND image LIKE '/img/editorial-%'");
        $db->executeStatement("UPDATE editorial_posts SET category = 'trend', image = '/brand/hero-3.jpg' WHERE id = 3 AND image LIKE '/img/editorial-%'");
        $db->executeStatement("UPDATE hero_slides SET text_fr = CONCAT(text_fr, ' · جمالكم غرامنا'), text_en = CONCAT(text_en, ' · جمالكم غرامنا'), text_ar = CONCAT(text_ar, ' · جمالكم غرامنا') WHERE id = 1 AND text_ar NOT LIKE '%غرامنا%' AND CHAR_LENGTH(text_ar) < 250");
        $posts = [
            ['brand', 'marque-du-mois-tom-ford', '/brand/bandeau-eau.jpg',
                ['La Marque du Mois : Tom Ford', 'Brand of the Month: Tom Ford', 'علامة الشهر: توم فورد'],
                ['Une maison de luxe, des parfums de caractère : entrez dans l\'univers Tom Ford.', 'A luxury house, fragrances with character: step into the world of Tom Ford.', 'دار أزياء فاخرة وعطور بشخصية قوية: ادخلي عالم توم فورد.'],
                ["Chaque mois, BAÏA met une maison en lumière. Ce mois-ci : Tom Ford, une signature de luxe contemporain reconnue pour ses parfums intenses et ses collections Private Blend.\n\nDécouvrez la sélection disponible chez BAÏA : eaux de parfum, bougies et soins du corps, 100 % authentiques, livrés en Algérie et en Tunisie avec paiement à la livraison.\n\nLe conseil de votre Beauty Bestie : commencez par un format découverte 10 ml pour trouver la fragrance qui vous ressemble.",
                    "Every month, BAÏA puts one house in the spotlight. This month: Tom Ford, a contemporary luxury signature known for its intense fragrances and Private Blend collections.\n\nDiscover the selection available at BAÏA: eaux de parfum, candles and body care, 100% authentic, delivered in Algeria and Tunisia with cash on delivery.\n\nYour Beauty Bestie's tip: start with a 10 ml discovery size to find the fragrance that suits you.",
                    "في كل شهر تسلّط بايا الضوء على دار واحدة. هذا الشهر: توم فورد، توقيع الفخامة المعاصرة المعروف بعطوره القوية ومجموعات Private Blend.\n\nاكتشفي التشكيلة المتوفرة لدى بايا: عطور وشموع وعناية بالجسم، أصلية 100٪ وتصلك في الجزائر وتونس مع الدفع عند الاستلام.\n\nنصيحة صديقتكِ في الجمال: ابدئي بحجم الاكتشاف 10 مل لتجدي العطر الذي يشبهك."]],
            ['trend', 'parfums-arabo-mediterraneens', '/brand/hero-1.jpg',
                ['Oud, ambre, fleur d\'oranger : le parfum arabo-méditerranéen', 'Oud, amber, orange blossom: the Arab-Mediterranean fragrance', 'العود والعنبر وزهر البرتقال: العطر العربي المتوسطي'],
                ['Décryptage d\'une tendance qui réconcilie héritage et modernité.', 'Decoding a trend that reconciles heritage and modernity.', 'قراءة في اتجاه يجمع بين الأصالة والعصرية.'],
                ["Les notes chaudes de l'oud, de l'ambre et du musc rencontrent la fraîcheur des agrumes et de la fleur d'oranger : c'est la signature arabo-méditerranéenne, aujourd'hui célébrée par les plus grandes maisons.\n\nCe que l'on retient : des sillages généreux, des accords boisés et floraux, et une façon très personnelle de superposer les parfums.\n\nChez BAÏA, nous valorisons cet héritage culturel avec des marques internationales prestigieuses adaptées à nos besoins locaux.",
                    "Warm notes of oud, amber and musk meet the freshness of citrus and orange blossom: the Arab-Mediterranean signature, now celebrated by the greatest houses.\n\nWhat stands out: generous trails, woody and floral accords, and a very personal way of layering fragrances.\n\nAt BAÏA, we celebrate this cultural heritage with prestigious international brands adapted to our local needs.",
                    "تلتقي النوتات الدافئة للعود والعنبر والمسك بانتعاش الحمضيات وزهر البرتقال: إنه التوقيع العربي المتوسطي الذي تحتفي به اليوم أكبر الدور.\n\nما يميّزه: أثر عطري سخي وتناغم خشبي وزهري وطريقة شخصية في طبقات العطور.\n\nفي بايا نعتزّ بهذا الموروث الثقافي عبر علامات دولية مرموقة مناسبة لاحتياجاتنا المحلية."]],
            ['guide', 'comment-choisir-son-parfum-d-hiver', '/brand/hero-2.jpg',
                ['Comment choisir son parfum d\'hiver ?', 'How to choose your winter fragrance?', 'كيف تختارين عطر الشتاء؟'],
                ['Notes, concentration, tenue : nos conseils pour bien choisir.', 'Notes, concentration, longevity: our tips for choosing well.', 'النوتات والتركيز والثبات: نصائحنا للاختيار الصحيح.'],
                ["En hiver, le froid atténue la diffusion des parfums : on privilégie des notes chaudes et enveloppantes (ambre, vanille, boisé, épices) et des concentrations plus élevées (eau de parfum, parfum).\n\n1. Choisissez la famille olfactive qui vous plaît : ambrée, boisée, gourmande ou florale poudrée.\n2. Préférez une eau de parfum ou un extrait pour une meilleure tenue.\n3. Testez sur la peau et attendez quelques heures : les notes de cœur et de fond se révèlent avec le temps.\n4. Pour hésiter moins, commencez par un format 10 ml.",
                    "In winter, the cold softens how fragrances project: favour warm, enveloping notes (amber, vanilla, woods, spices) and higher concentrations (eau de parfum, parfum).\n\n1. Pick the olfactory family you love: amber, woody, gourmand or powdery floral.\n2. Prefer an eau de parfum or extract for better longevity.\n3. Test on your skin and wait a few hours: heart and base notes reveal themselves over time.\n4. To hesitate less, start with a 10 ml size.",
                    "في الشتاء يخفّف البرد من انتشار العطور، لذا نفضّل النوتات الدافئة (العنبر، الفانيلا، الخشب، التوابل) وتركيزات أعلى (أو دو بارفان، بارفان).\n\n1. اختاري العائلة العطرية التي تحبينها: عنبرية أو خشبية أو حلوة أو زهرية بودرية.\n2. فضّلي أو دو بارفان أو خلاصة العطر لثبات أفضل.\n3. جرّبي على بشرتك وانتظري ساعات: تظهر نوتات القلب والقاعدة مع الوقت.\n4. لتتردّدي أقل، ابدئي بحجم 10 مل."]],
        ];
        foreach ($posts as [$cat, $slug, $img, $t, $e, $b]) {
            if ($db->fetchOne('SELECT id FROM editorial_posts WHERE slug = ?', [$slug])) continue;
            $db->insert('editorial_posts', ['category' => $cat, 'slug' => $slug, 'image' => $img, 'title_fr' => $t[0], 'title_en' => $t[1], 'title_ar' => $t[2], 'excerpt_fr' => $e[0], 'excerpt_en' => $e[1], 'excerpt_ar' => $e[2], 'body_fr' => $b[0], 'body_en' => $b[1], 'body_ar' => $b[2], 'is_published' => 1]);
            $n++;
        }
        return $n;
    }
}
