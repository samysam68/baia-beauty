// Données de BASE (graines) — copiées dans le store au premier lancement (src/db/seed.ts).
// Ensuite, tout se gère depuis le back-office (/admin). Images : /public/img (scripts/gen-images.mjs).
export type { Lang, L3, Product, CategoryKey, Shade, Size } from '../db/types'
import type { L3 } from '../db/types'

export const CATEGORY_SEED = [
  { key: 'makeup', name: { fr: 'Maquillage', en: 'Makeup', ar: 'مكياج' } as L3, img: '/img/cat-makeup.svg' },
  { key: 'skincare', name: { fr: 'Soins visage', en: 'Skincare', ar: 'العناية بالبشرة' } as L3, img: '/img/cat-skincare.svg' },
  { key: 'fragrance', name: { fr: 'Parfums', en: 'Fragrance', ar: 'عطور' } as L3, img: '/img/cat-fragrance.svg' },
  { key: 'hair', name: { fr: 'Cheveux', en: 'Hair', ar: 'الشعر' } as L3, img: '/img/cat-hair.svg' },
  { key: 'body', name: { fr: 'Corps & bain', en: 'Body & bath', ar: 'الجسم والاستحمام' } as L3, img: '/img/cat-body.svg' },
  { key: 'tools', name: { fr: 'Accessoires', en: 'Tools', ar: 'إكسسوارات' } as L3, img: '/img/cat-tools.svg' },
]

export const BRAND_SEED = [
  'MAC Cosmetics', 'Rare Beauty', 'Laura Mercier', 'Urban Decay', 'Fenty Beauty', 'KVD Beauty', 'Too Faced', 'Dior',
  'CeraVe', 'Garnier', 'Charlotte Tilbury', 'Huda Beauty', 'The Ordinary', 'Olaplex', 'Maybelline', 'La Roche-Posay',
]

interface SeedProduct {
  id: number
  brandId: number
  name: string
  cat: string
  price: number
  oldPrice?: number
  badge?: 'new' | 'bestSeller' | 'sale'
  shades?: { name: string; color: string }[]
  sizes?: { label: string; price: number }[]
  stock: number
  rating: number
  reviews: number
  views: number
  sold: number
  isNew?: boolean
}

export const PRODUCT_SEED: SeedProduct[] = [
  { id: 1, brandId: 1, name: 'Matte Lipstick', cat: 'makeup', price: 4500, stock: 24, rating: 4.8, reviews: 312, views: 5400, sold: 410,
    shades: [{ name: 'Ruby Woo', color: '#b3121f' }, { name: 'Velvet Teddy', color: '#b7716a' }, { name: 'Chili', color: '#a8352b' }, { name: 'Mehr', color: '#c06b78' }] },
  { id: 2, brandId: 2, name: 'Soft Pinch Liquid Blush', cat: 'makeup', price: 5200, stock: 8, rating: 4.9, reviews: 540, views: 7600, sold: 530, badge: 'bestSeller',
    shades: [{ name: 'Joy', color: '#f08a78' }, { name: 'Hope', color: '#e9a39a' }, { name: 'Grace', color: '#d97a8e' }] },
  { id: 3, brandId: 3, name: 'Translucent Powder', cat: 'makeup', price: 3800, stock: 40, rating: 4.7, reviews: 201, views: 3100, sold: 220,
    sizes: [{ label: 'Travel 9g', price: 3800 }, { label: 'Full 29g', price: 9800 }] },
  { id: 4, brandId: 4, name: 'Naked Palette 3', cat: 'makeup', price: 8900, stock: 15, rating: 4.9, reviews: 689, views: 9800, sold: 640, badge: 'new', isNew: true },
  { id: 5, brandId: 5, name: "Pro Filt'r Foundation", cat: 'makeup', price: 7200, stock: 3, rating: 4.6, reviews: 455, views: 8200, sold: 380,
    shades: [{ name: '120', color: '#f1d2b4' }, { name: '240', color: '#e0b48d' }, { name: '330', color: '#c58f65' }, { name: '450', color: '#9c6a46' }, { name: '490', color: '#6e4631' }] },
  { id: 6, brandId: 6, name: 'Tattoo Liner', cat: 'makeup', price: 4100, stock: 60, rating: 4.5, reviews: 144, views: 2400, sold: 190 },
  { id: 7, brandId: 7, name: 'Better Than Sex Mascara', cat: 'makeup', price: 5500, stock: 33, rating: 4.7, reviews: 760, views: 6900, sold: 580, badge: 'bestSeller' },
  { id: 8, brandId: 8, name: 'Sauvage Eau de Parfum', cat: 'fragrance', price: 21500, stock: 12, rating: 4.9, reviews: 233, views: 6100, sold: 170,
    sizes: [{ label: '60 ml', price: 21500 }, { label: '100 ml', price: 28900 }, { label: '200 ml', price: 39900 }] },
  { id: 9, brandId: 9, name: 'Moisturizing Cream', cat: 'skincare', price: 3900, stock: 70, rating: 4.8, reviews: 920, views: 7300, sold: 810,
    sizes: [{ label: '177 ml', price: 3900 }, { label: '454 ml', price: 6900 }] },
  { id: 10, brandId: 10, name: 'Hydra Bomb Sheet Mask', cat: 'skincare', price: 450, stock: 200, rating: 4.4, reviews: 310, views: 2600, sold: 960 },
  { id: 11, brandId: 11, name: 'Pillow Talk Lipstick', cat: 'makeup', price: 6200, oldPrice: 7400, stock: 18, rating: 4.9, reviews: 880, views: 9100, sold: 700, badge: 'sale',
    shades: [{ name: 'Pillow Talk', color: '#c77c86' }, { name: 'Pillow Talk Medium', color: '#b4545f' }] },
  { id: 12, brandId: 12, name: 'Lip Contour Pencil', cat: 'makeup', price: 3200, stock: 45, rating: 4.6, reviews: 205, views: 2800, sold: 260,
    shades: [{ name: 'Bombshell', color: '#a05a5e' }, { name: 'Very Vanilla', color: '#c99a84' }] },
  { id: 13, brandId: 13, name: 'Niacinamide 10% + Zinc 1%', cat: 'skincare', price: 2900, stock: 90, rating: 4.7, reviews: 1220, views: 11000, sold: 1100, badge: 'bestSeller',
    sizes: [{ label: '30 ml', price: 2900 }, { label: '60 ml', price: 4900 }] },
  { id: 14, brandId: 14, name: 'No.3 Hair Perfector', cat: 'hair', price: 7800, stock: 0, rating: 4.8, reviews: 530, views: 4200, sold: 340,
    sizes: [{ label: '100 ml', price: 7800 }, { label: '250 ml', price: 14500 }] },
  { id: 15, brandId: 15, name: 'Sky High Mascara', cat: 'makeup', price: 2800, stock: 120, rating: 4.5, reviews: 640, views: 5200, sold: 770, isNew: true, badge: 'new' },
  { id: 16, brandId: 16, name: 'Anthelios UV Sunscreen SPF50', cat: 'body', price: 4600, stock: 55, rating: 4.8, reviews: 410, views: 3900, sold: 450,
    sizes: [{ label: '50 ml', price: 4600 }, { label: '100 ml', price: 7200 }] },
]

export const SAMPLE_SEED = [
  { name: 'Dior Sauvage', note: 'Eau de parfum · 1ml', img: '/img/p08.svg', stock: 500 },
  { name: 'CeraVe Moisturizer', note: 'Daily lotion · 5ml', img: '/img/p09.svg', stock: 500 },
  { name: 'Garnier Hydra Bomb', note: 'Sheet mask · 1pc', img: '/img/p10.svg', stock: 500 },
]

export const HERO_SEED = [
  { img: '/img/hero-1.svg', to: '/c/makeup',
    title: { fr: 'Votre beauté, notre signature', en: 'Your beauty, our signature', ar: 'جمالك، توقيعنا' },
    text: { fr: 'Maquillage des plus grandes marques, livré chez vous.', en: 'Makeup from the biggest brands, delivered to your door.', ar: 'مكياج من أكبر العلامات، يصلك إلى باب بيتك.' },
    cta: { fr: 'Découvrir le maquillage', en: 'Discover makeup', ar: 'اكتشفي المكياج' } },
  { img: '/img/hero-2.svg', to: '/c/fragrance',
    title: { fr: "Parfums d'exception", en: 'Exceptional fragrances', ar: 'عطور استثنائية' },
    text: { fr: 'Les fragrances iconiques à portée de main.', en: 'Iconic scents within reach.', ar: 'أشهر العطور بين يديك.' },
    cta: { fr: 'Voir les parfums', en: 'Shop fragrance', ar: 'تسوقي العطور' } },
  { img: '/img/hero-3.svg', to: '/new',
    title: { fr: 'Les nouveautés BAIA', en: 'BAIA new arrivals', ar: 'جديد BAIA' },
    text: { fr: 'Les dernières tendances, fraîchement arrivées.', en: 'The latest trends, freshly landed.', ar: 'أحدث الصيحات وصلت للتو.' },
    cta: { fr: 'Voir les nouveautés', en: "See what's new", ar: 'شاهدي الجديد' } },
]

export const POST_SEED = [
  {
    img: '/img/editorial-1.svg', date: '2026-10-20',
    title: { fr: 'Le rouge à lèvres parfait selon votre teint', en: 'The perfect red lipstick for your skin tone', ar: 'أحمر الشفاه المثالي حسب لون بشرتك' },
    excerpt: { fr: 'Nos experts BAIA vous guident pour trouver votre rouge signature.', en: 'Our BAIA experts help you find your signature red.', ar: 'خبراء BAIA يساعدونك في إيجاد أحمرك المميز.' },
    body: { fr: 'Un rouge à lèvres bien choisi transforme un look. Pour les teints clairs, privilégiez les rouges bleutés ; pour les teints dorés, les rouges orangés ; pour les peaux foncées, les rouges profonds et baies. Testez toujours sur la pulpe du doigt avant de choisir.', en: 'A well-chosen lipstick transforms a look. Fair skin loves blue-based reds; golden skin suits orange reds; deeper skin shines in rich berry reds. Always swatch on your fingertip first.', ar: 'أحمر الشفاه المناسب يغيّر الإطلالة بالكامل. البشرة الفاتحة تناسبها الدرجات الباردة، والذهبية الدرجات البرتقالية، والداكنة الدرجات العميقة. جرّبيه دائماً على طرف إصبعك أولاً.' },
  },
  {
    img: '/img/editorial-2.svg', date: '2026-10-12',
    title: { fr: 'Routine soin en 4 étapes', en: 'A 4-step skincare routine', ar: 'روتين عناية من 4 خطوات' },
    excerpt: { fr: 'Nettoyer, traiter, hydrater, protéger : l’essentiel pour une peau éclatante.', en: 'Cleanse, treat, moisturise, protect: the essentials for glowing skin.', ar: 'نظّفي، عالجي، رطّبي، احمي: الأساس لبشرة مشرقة.' },
    body: { fr: 'Le matin : nettoyant doux, sérum à la niacinamide, crème hydratante puis SPF 50. Le soir : démaquillage, nettoyant, sérum et crème. La régularité compte plus que le nombre de produits.', en: 'Morning: gentle cleanser, niacinamide serum, moisturiser then SPF 50. Evening: remove makeup, cleanse, serum and cream. Consistency matters more than the number of products.', ar: 'الصباح: غسول لطيف، سيروم النياسيناميد، مرطّب ثم واقٍ من الشمس. المساء: إزالة المكياج، تنظيف، سيروم وكريم. الانتظام أهم من عدد المنتجات.' },
  },
  {
    img: '/img/editorial-3.svg', date: '2026-09-30',
    title: { fr: 'Tendances maquillage de la saison', en: 'This season’s makeup trends', ar: 'اتجاهات المكياج لهذا الموسم' },
    excerpt: { fr: 'Blush liquide, yeux nude et lèvres glossy : ce qu’on adopte.', en: 'Liquid blush, nude eyes and glossy lips: what we are loving.', ar: 'أحمر خدود سائل وعيون نيود وشفاه لامعة: ما نعشقه.' },
    body: { fr: 'Le blush liquide apporte un effet bonne mine naturel. Les palettes nudes se portent en un geste, et les lèvres glossy reviennent en force avec des finis miroir.', en: 'Liquid blush gives a natural glow. Nude palettes are an easy one-swipe look, and glossy lips return with mirror finishes.', ar: 'أحمر الخدود السائل يمنح إشراقة طبيعية. بالتات النيود سهلة الاستخدام، والشفاه اللامعة تعود بقوة.' },
  },
]

export const SOCIAL_SEED = [
  { platform: 'instagram' as const, handle: '@amel.beauty', img: '/img/social-1.svg', url: 'https://www.instagram.com/' },
  { platform: 'tiktok' as const, handle: '@sarra.glow', img: '/img/social-2.svg', url: 'https://www.tiktok.com/' },
  { platform: 'instagram' as const, handle: '@lina.makeup', img: '/img/social-3.svg', url: 'https://www.instagram.com/' },
  { platform: 'tiktok' as const, handle: '@yasmine.skin', img: '/img/social-4.svg', url: 'https://www.tiktok.com/' },
]

export interface Review {
  id: number
  author: string
  avatar: string
  rating: number
  date: string
  text: L3
}
export const REVIEWS: Review[] = [
  { id: 1, author: 'Amel B.', avatar: '/img/avatar-1.svg', rating: 5, date: '2026-10-02', text: { fr: 'Produit magnifique, tenue incroyable toute la journée !', en: 'Beautiful product, amazing all-day wear!', ar: 'منتج رائع وثبات مذهل طوال اليوم!' } },
  { id: 2, author: 'Sarra M.', avatar: '/img/avatar-2.svg', rating: 4, date: '2026-09-21', text: { fr: 'Très bon rapport qualité/prix, livraison rapide.', en: 'Great value, fast delivery.', ar: 'جودة ممتازة مقابل السعر وتوصيل سريع.' } },
  { id: 3, author: 'Lina K.', avatar: '/img/avatar-3.svg', rating: 5, date: '2026-09-10', text: { fr: 'Je rachète à chaque fois, la teinte est parfaite.', en: 'I rebuy every time, the shade is perfect.', ar: 'أعيد شراءه دائماً، الدرجة مثالية.' } },
  { id: 4, author: 'Yasmine T.', avatar: '/img/avatar-4.svg', rating: 4, date: '2026-08-28', text: { fr: 'Texture agréable, je recommande.', en: 'Lovely texture, recommended.', ar: 'ملمس رائع، أنصح به.' } },
]

export const REGIONS = {
  DZ: ['Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira', 'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret', 'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda', 'Skikda', 'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', "M'Sila", 'Mascara', 'Ouargla', 'Oran', 'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela', 'Souk Ahras', 'Tipaza', 'Mila', 'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun', 'Bordj Badji Mokhtar', 'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', "El M'Ghair", 'El Menia'],
  TN: ['Tunis', 'Ariana', 'Ben Arous', 'Manouba', 'Nabeul', 'Zaghouan', 'Bizerte', 'Béja', 'Jendouba', 'Le Kef', 'Siliana', 'Sousse', 'Monastir', 'Mahdia', 'Sfax', 'Kairouan', 'Kasserine', 'Sidi Bouzid', 'Gabès', 'Médenine', 'Tataouine', 'Gafsa', 'Tozeur', 'Kébili'],
} as const
