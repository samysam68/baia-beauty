export type Lang = 'fr' | 'en' | 'ar'
export type L3 = Record<Lang, string>
export type CategoryKey = string

export interface Shade { name: string; color: string }
export interface Size { label: string; price: number }

export interface Product {
  id: number
  brandId: number
  cat: CategoryKey
  /** id de la sous-catégorie (facultatif) */
  sub?: number | null
  /** variantes : même `group` = même produit (formats d'un parfum, teintes d'un maquillage) */
  group?: string | null
  /** libellé de la variante : « 100 ml », nom de teinte… */
  variant?: string
  /** couleur de la pastille de teinte (#rrggbb), facultative */
  vcolor?: string
  sku: string
  name: string
  desc: L3
  howTo: L3
  /** onglet « Détails » : bénéfices, notes olfactives, ingrédients, caractéristiques */
  details: L3
  /** vrai si la fiche a une description (utile quand la liste est allégée) */
  hasDesc?: boolean
  /** prix en euros (importé) : le prix en dinars = euros × taux du back-office */
  priceEur?: number | null
  price: number
  oldPrice?: number
  stock: number
  badge?: 'new' | 'bestSeller' | 'sale'
  isNew?: boolean
  active: boolean
  img: string
  gallery: string[]
  video?: string
  metaTitle?: string
  metaDescription?: string
  shades: Shade[]
  sizes: Size[]
  rating: number
  reviews: number
  views: number
  sold: number
  createdAt: string
}

export interface SeoTpl { title: L3; description: L3 }
export type SeoTplKey = 'product' | 'category' | 'brand' | 'shop' | 'new'
/** Partie publique de la configuration SEO (titres, descriptions, mots-clés) : aucun identifiant sensible. */
export interface SeoPublic {
  siteName: string
  tagline: L3
  home: SeoTpl
  keywords: Record<Lang, string[]>
  templates: Record<SeoTplKey, SeoTpl>
  social: { ogImage: string; twitter: string }
  index: boolean
}
/** Configuration complète (superadmin). */
export interface SeoConfig extends Omit<SeoPublic, 'index'> {
  org: { city: string; postalCode: string; foundingYear: string; areaServed: ('DZ' | 'TN')[] }
  tracking: { googleVerification: string; bingVerification: string; ga4: string; gtm: string; metaPixel: string; tiktokPixel: string }
  robots: { index: boolean; disallow: string; extra: string }
  sitemap: { categories: boolean; brands: boolean; products: boolean; posts: boolean }
}
export interface Category { id: number; key: string; name: L3; img: string; order: number; active: boolean }
/** Sous-catégorie : rattachée à une catégorie (categoryId). Ex. Crème > Peau sèche, Peau douce. */
export interface Subcategory { id: number; categoryId: number; key: string; name: L3; order: number; active: boolean }
export interface Brand { id: number; name: string; img: string; featured: boolean; active: boolean }
export interface Sample { id: number; name: string; note: string; img: string; stock: number; active: boolean }
export interface HeroSlide { id: number; img: string; video?: string; to: string; title: L3; text: L3; cta: L3; order: number; active: boolean }
export interface Post { id: number; category: 'brand' | 'tutorial' | 'trend' | 'guide'; img: string; title: L3; excerpt: L3; body: L3; date: string; published: boolean }
/** Actualité des marques (accueil) : visuel + marque (facultative) + titre + texte + lien. */
export interface BrandNews { id: number; brandId: number | null; img: string; logo: string; title: L3; text: L3; link: string; order: number; active: boolean }
export interface Social { id: number; platform: 'instagram' | 'tiktok'; handle: string; img: string; url: string; active: boolean }

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'returned'
export type Country = 'DZ' | 'TN'

export interface OrderItem {
  productId: number | null
  name: string
  brand: string
  shade?: string
  size?: string
  unitPrice: number
  qty: number
}
export interface OrderEvent { status: OrderStatus; date: string; by?: string; note?: string }
export interface Order {
  id: number
  number: string
  date: string // ISO
  customer: string
  phone: string
  email?: string
  country: Country
  region: string
  deliveryType?: DeliveryType
  address: string
  notes?: string
  items: OrderItem[]
  subtotal: number
  discount: number
  shipping: number
  tax: number
  total: number
  promo?: string
  sampleName?: string
  payment: 'cod' | 'online'
  paid: boolean
  status: OrderStatus
  history: OrderEvent[]
  token?: string
}

export interface Promo {
  id: number
  code: string
  type: 'percent' | 'fixed'
  value: number
  minOrder: number
  maxUses?: number
  used: number
  firstOrderOnly: boolean
  start?: string
  end?: string
  active: boolean
}
export interface ShippingZone {
  id: number
  country: Country
  mode: 'free' | 'fixed' | 'free_from'
  fee: number
  threshold: number
  daysMin: number
  daysMax: number
  active: boolean
}
export interface ShippingRate {
  id: number
  country: Country
  region: string
  homeFee: number
  deskFee: number
  daysMin: number
  daysMax: number
  active: boolean
}
export type DeliveryType = 'home' | 'desk'
export interface CmsPage { id: number; key: string; title: L3; body: L3; img: string; published: boolean }
export interface TeamMember { id: number; name: string; role: L3; bio: L3; img: string; order: number; active: boolean }
export interface Faq { id: number; question: L3; answer: L3; order: number; active: boolean }
export interface ContactMessage { id: number; name: string; email: string; phone: string; subject: string; message: string; status: 'new' | 'read'; date: string }
export interface Subscriber {
  id: number
  email: string
  source: 'popup' | 'footer' | 'checkout' | 'account' | 'admin'
  lang: Lang
  promo?: string
  date: string
  active: boolean
}
export interface Campaign { id: number; subject: string; body: string; segment: string; recipients: number; date: string; by: string }

export type Role = 'superadmin' | 'admin' | 'manager'
export interface AdminUser {
  id: number
  name: string
  email: string
  phone?: string
  role: Role
  active: boolean
  createdAt: string
  lastLoginAt?: string | null
  password?: string
  twoFactor?: boolean
  expiresAt?: string
  weakPassword?: boolean
  recoveryLeft?: number
}

export interface Settings {
  shopName: string
  currency: string
  vatRate: number
  freeShippingThreshold: number
  defaultShippingFee: number
  lowStockThreshold: number
  /** taux de change euro → dinar appliqué aux produits importés avec un prix en euros */
  eurRate: number
  welcomePromo: string
  defaultLang: Lang
  orderPrefix: string
  contactEmail: string
  contactPhone: string
  address: string
  legalName: string
  taxId: string
  tradeRegister: string
  smsProvider: string
  instagram: string
  tiktok: string
  facebook: string
  docFooter: string
  maintenance: boolean
  smsOnOrder: boolean
  smsOnStatus: boolean
  otpCheckout: boolean
  siteUrl: string
  seoTitle: string
  seoDescription: string
}

/** Contenu modifiable de la page d'accueil. Champ vide = texte par défaut du site. */
export interface HomeContent {
  animations: boolean
  announce: { enabled: boolean; text: L3 }
  usps: { title: L3; text: L3 }[]
  categoriesTitle: L3
  concept: { eyebrow: string; title: L3; text: L3; cta: L3; img: string }
  weekPickTitle: L3
  newsTitle: L3
  brandMonth: { title: L3; text: L3; cta: L3 }
  socialTitle: L3
  newsletter: { title: L3; text: L3; cta: L3 }
  footer: { about: L3; pay: L3 }
}

export interface Activity { id: number; date: string; user: string; action: string; entity: string }

export interface DbState {
  version: number
  settings: Settings
  products: Product[]
  brands: Brand[]
  categories: Category[]
  subcategories: Subcategory[]
  samples: Sample[]
  heroSlides: HeroSlide[]
  posts: Post[]
  social: Social[]
  brandNews: BrandNews[]
  orders: Order[]
  promos: Promo[]
  shipping: ShippingZone[]
  shippingRates: ShippingRate[]
  pages: CmsPage[]
  faqs: Faq[]
  team: TeamMember[]
  messages: ContactMessage[]
  seo?: SeoPublic
  home?: HomeContent | null
  seoConfig?: SeoConfig | null
  subscribers: Subscriber[]
  campaigns: Campaign[]
  adminUsers: AdminUser[]
  activity: Activity[]
}

export type CollKey =
  | 'products' | 'brands' | 'categories' | 'subcategories' | 'samples' | 'heroSlides' | 'posts' | 'social' | 'brandNews'
  | 'promos' | 'shipping' | 'shippingRates' | 'pages' | 'faqs' | 'team' | 'messages' | 'subscribers' | 'adminUsers' | 'campaigns'
