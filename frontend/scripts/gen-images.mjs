// Génère des illustrations SVG d'EXEMPLE (produits, bannières, catégories, marques, éditorial, social).
// À remplacer par les vraies images du client : garder simplement les mêmes noms de fichiers
// (ou modifier src/data/mock.ts).   Usage : node scripts/gen-images.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'img')
mkdirSync(OUT, { recursive: true })
const write = (name, svg) => writeFileSync(join(OUT, name), svg)

const shade = (hex, amt) => {
  const n = parseInt(hex.slice(1), 16)
  const c = (v) => Math.max(0, Math.min(255, v + amt))
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, '0')).join('')
}

// ---------- Objets (dessinés dans un repère 400x500, centrés ~x=200) ----------
const OBJ = {
  lipstick: (a) => `
    <rect x="168" y="285" width="64" height="130" rx="6" fill="#1b1b1f"/>
    <rect x="168" y="285" width="64" height="14" fill="#c9a24b"/>
    <rect x="176" y="248" width="48" height="40" fill="#2a2a30"/>
    <path d="M178 250V200q0-20 22-30l22 30v50z" fill="${a}"/>
    <path d="M182 250V204q0-12 10-18" stroke="#fff" stroke-opacity=".35" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  bottle: (a) => `
    <rect x="150" y="265" width="100" height="150" rx="14" fill="${a}"/>
    <rect x="150" y="265" width="100" height="150" rx="14" fill="url(#gl)"/>
    <rect x="186" y="222" width="28" height="48" fill="#222"/>
    <rect x="172" y="170" width="56" height="56" rx="8" fill="#111"/>
    <rect x="200" y="150" width="34" height="14" rx="4" fill="#111"/>
    <rect x="162" y="320" width="76" height="50" rx="3" fill="#fff" fill-opacity=".85"/>
    <rect x="170" y="332" width="60" height="5" fill="#222" opacity=".7"/><rect x="170" y="344" width="40" height="4" fill="#222" opacity=".4"/>`,
  compact: (a) => `
    <ellipse cx="200" cy="352" rx="118" ry="34" fill="#17171b"/>
    <ellipse cx="200" cy="336" rx="118" ry="34" fill="#2a2a30"/>
    <ellipse cx="200" cy="318" rx="112" ry="30" fill="${a}"/>
    <ellipse cx="200" cy="316" rx="82" ry="20" fill="${shade(a, 26)}"/>
    <ellipse cx="170" cy="310" rx="30" ry="6" fill="#fff" fill-opacity=".25"/>`,
  palette: (a) => `
    <rect x="96" y="120" width="208" height="120" rx="12" fill="#1c1c20" transform="rotate(-4 200 180)"/>
    <rect x="108" y="132" width="184" height="96" rx="6" fill="#d9d9dd" transform="rotate(-4 200 180)"/>
    <rect x="86" y="250" width="228" height="150" rx="12" fill="#1c1c20"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${102 + (i % 3) * 70}" y="${266 + Math.floor(i / 3) * 60}" width="60" height="50" rx="5" fill="${shade(a, [-60, -20, 20, 50, -35, 5][i])}"/>`).join('')}`,
  pencil: (a) => `
    <g transform="rotate(-28 200 300)">
      <rect x="186" y="120" width="28" height="270" rx="3" fill="#18181b"/>
      <rect x="186" y="120" width="28" height="22" fill="#c9a24b"/>
      <path d="M186 390h28l-14 40z" fill="#e6c9a8"/>
      <path d="M193 410h14l-7 20z" fill="${a}"/>
      <rect x="192" y="170" width="4" height="200" fill="#fff" fill-opacity=".18"/>
    </g>`,
  mascara: (a) => `
    <rect x="182" y="250" width="36" height="170" rx="5" fill="#17171b"/>
    <rect x="182" y="250" width="36" height="12" fill="${a}"/>
    <rect x="176" y="130" width="48" height="125" rx="8" fill="#242429"/>
    <rect x="176" y="150" width="48" height="8" fill="#c9a24b"/>
    <g transform="translate(268 150)"><rect x="-2" y="0" width="4" height="150" fill="#555"/>
      ${Array.from({ length: 14 }, (_, i) => `<path d="M0 ${150 - i * 8}l-14 -6M0 ${150 - i * 8}l14 -6" stroke="#111" stroke-width="3" stroke-linecap="round"/>`).join('')}</g>`,
  perfume: (a) => `
    <rect x="135" y="255" width="130" height="165" rx="12" fill="${a}" fill-opacity=".9"/>
    <rect x="135" y="255" width="130" height="165" rx="12" fill="url(#gl)"/>
    <rect x="148" y="300" width="104" height="82" rx="3" fill="#fff" fill-opacity=".92"/>
    <rect x="160" y="318" width="80" height="6" fill="#111"/><rect x="170" y="334" width="60" height="4" fill="#111" opacity=".5"/>
    <rect x="176" y="222" width="48" height="36" fill="#c9a24b"/>
    <rect x="166" y="170" width="68" height="56" rx="6" fill="#1b1b1f"/>`,
  jar: (a) => `
    <rect x="110" y="270" width="180" height="42" rx="8" fill="#17171b"/>
    <rect x="118" y="308" width="164" height="100" rx="14" fill="${a}"/>
    <rect x="118" y="308" width="164" height="100" rx="14" fill="url(#gl)"/>
    <rect x="138" y="335" width="124" height="44" rx="3" fill="#fff" fill-opacity=".88"/>
    <rect x="150" y="347" width="76" height="6" fill="#111"/><rect x="150" y="361" width="50" height="4" fill="#111" opacity=".5"/>`,
  tube: (a) => `
    <path d="M148 150h104l-8 250h-88z" fill="${a}"/>
    <path d="M148 150h104l-8 250h-88z" fill="url(#gl)"/>
    <rect x="150" y="400" width="100" height="40" rx="6" fill="#111"/>
    <rect x="152" y="140" width="96" height="18" rx="3" fill="#bbb"/>
    <rect x="168" y="230" width="64" height="90" rx="3" fill="#fff" fill-opacity=".9"/>
    <rect x="176" y="248" width="48" height="6" fill="#111"/><rect x="176" y="262" width="34" height="4" fill="#111" opacity=".5"/>`,
  dropper: (a) => `
    <rect x="150" y="285" width="100" height="130" rx="12" fill="${a}"/>
    <rect x="150" y="285" width="100" height="130" rx="12" fill="url(#gl)"/>
    <rect x="182" y="255" width="36" height="34" fill="#c9a24b"/>
    <rect x="186" y="170" width="28" height="90" rx="14" fill="#17171b"/>
    <rect x="164" y="320" width="72" height="56" rx="3" fill="#fff" fill-opacity=".9"/>
    <rect x="172" y="334" width="56" height="5" fill="#111"/>`,
  pouch: (a) => `
    <path d="M128 200h144l8 220H120z" fill="${a}"/>
    <path d="M128 200h144l8 220H120z" fill="url(#gl)"/>
    <path d="M128 200l8 -10 8 10 8 -10 8 10 8 -10 8 10 8 -10 8 10 8 -10 8 10 8 -10 8 10 8 -10 8 10" stroke="#fff" stroke-opacity=".6" fill="none" stroke-width="3"/>
    <circle cx="200" cy="290" r="38" fill="#fff" fill-opacity=".85"/>
    <rect x="156" y="345" width="88" height="6" fill="#111" opacity=".7"/>`,
}

const defs = `<defs><linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>`

const productSvg = (type, accent, bg1, bg2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="800" height="1000">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>${defs}
<rect width="400" height="500" fill="url(#bg)"/>
<circle cx="330" cy="90" r="120" fill="#fff" fill-opacity=".12"/>
<g transform="translate(200 300) scale(1.28) translate(-200 -300)">
<ellipse cx="205" cy="432" rx="110" ry="12" fill="#000" fill-opacity=".18"/>
${OBJ[type](accent)}</g></svg>`

// ---------- Produits ----------
// [fichier, type, accent, fond1, fond2]
const PRODUCTS = [
  ['p01', 'lipstick', '#c1121f', '#1d1d22', '#3a3a42'],
  ['p02', 'dropper', '#ff8c78', '#f6b9aa', '#f3d2c4'],
  ['p03', 'compact', '#d8a77c', '#e9b48a', '#f2cfae'],
  ['p04', 'palette', '#b98a7a', '#f4b6a6', '#f0c8b8'],
  ['p05', 'bottle', '#e0a56f', '#f0c4a8', '#f6dcc8'],
  ['p06', 'pencil', '#222222', '#f2cfc4', '#f7e3da'],
  ['p07', 'mascara', '#d4a017', '#e9b48a', '#f4cfae'],
  ['p08', 'perfume', '#3b5b73', '#c8d3da', '#e6ecef'],
  ['p09', 'jar', '#2f6f5e', '#d6e4dd', '#eef4f0'],
  ['p10', 'pouch', '#a8c4a2', '#e3ecdc', '#f4f8ef'],
  ['p11', 'lipstick', '#d86a86', '#f3c6d2', '#f9e2e8'],
  ['p12', 'pencil', '#8b3a4a', '#e8c9cf', '#f5e6e9'],
  ['p13', 'dropper', '#9aa7b5', '#dde4ea', '#f1f4f7'],
  ['p14', 'tube', '#2b2b30', '#d9cfc7', '#efe8e2'],
  ['p15', 'mascara', '#1a1a1f', '#f4d3c4', '#fae8df'],
  ['p16', 'tube', '#f3d36b', '#fbe9a6', '#fdf5d3'],
]
for (const [id, type, a, b1, b2] of PRODUCTS) write(`${id}.svg`, productSvg(type, a, b1, b2))

// ---------- Bannières hero (1600x640) ----------
const heroSvg = (b1, b2, items) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 640" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient></defs>${defs}
<rect width="1600" height="640" fill="url(#bg)"/>
<circle cx="1250" cy="120" r="320" fill="#fff" fill-opacity=".14"/><circle cx="1500" cy="560" r="260" fill="#fff" fill-opacity=".10"/>
${items.map(([t, a, x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${OBJ[t](a)}</g>`).join('')}</svg>`
write('hero-1.svg', heroSvg('#f6b9aa', '#f3dccf', [['lipstick', '#c1121f', 640, 40, 1.15], ['bottle', '#e0a56f', 870, 90, 1.05], ['palette', '#b98a7a', 1060, 60, 1.1]]))
write('hero-2.svg', heroSvg('#cfd9e0', '#eef2f4', [['perfume', '#3b5b73', 660, 30, 1.25], ['dropper', '#9aa7b5', 910, 80, 1.1], ['jar', '#2f6f5e', 1110, 110, 1.05]]))
write('hero-3.svg', heroSvg('#f3c6d2', '#fbe9ee', [['mascara', '#d4a017', 650, 50, 1.2], ['lipstick', '#d86a86', 880, 40, 1.2], ['compact', '#d8a77c', 1090, 100, 1.1]]))

// ---------- Catégories (carrés) ----------
const CATS = [['makeup', 'lipstick', '#172e48', '#cfdbe6', '#eaf0f5'], ['skincare', 'jar', '#0e4a6b', '#c4d8e2', '#e8f1f5'], ['fragrance', 'perfume', '#172e48', '#b9cde0', '#e3ecf4'], ['hair', 'tube', '#2a3f8f', '#d8dff0', '#eef1f9'], ['body', 'pouch', '#0e4a6b', '#e8e1d4', '#f6f2ea'], ['home', 'jar', '#8a6d3b', '#e8e1d4', '#f6f2ea'], ['tools', 'pencil', '#2a3f8f', '#e8e1d4', '#f6f2ea']]
for (const [k, t, a, b1, b2] of CATS) write(`cat-${k}.svg`, productSvg(t, a, b1, b2))

// ---------- Marques (bannière + logo texte) ----------
const BRANDS = ['MAC Cosmetics', 'Rare Beauty', 'Laura Mercier', 'Urban Decay', 'Fenty Beauty', 'KVD Beauty', 'Too Faced', 'Dior', 'CeraVe', 'Garnier', 'Charlotte Tilbury', 'Huda Beauty', 'The Ordinary', 'Olaplex', 'Maybelline', 'La Roche-Posay']
BRANDS.forEach((b, i) => {
  const [id, type, a, b1, b2] = PRODUCTS[i]
  write(`brand-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient></defs>${defs}
<rect width="1200" height="500" fill="url(#bg)"/><circle cx="1000" cy="100" r="260" fill="#fff" fill-opacity=".14"/>
<g transform="translate(700 20) scale(.95)">${OBJ[type](a)}</g>
</svg>`)
})

// ---------- Éditorial (900x600) ----------
;[['#f6b9aa', '#f9dcd1', 'lipstick', '#c1121f'], ['#cfd9e0', '#eef2f4', 'dropper', '#9aa7b5'], ['#f3c6d2', '#fbe9ee', 'palette', '#b98a7a']].forEach(([b1, b2, t, a], i) =>
  write(`editorial-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient></defs>${defs}
<rect width="900" height="600" fill="url(#bg)"/><circle cx="700" cy="120" r="220" fill="#fff" fill-opacity=".16"/>
<g transform="translate(250 40) scale(1.1)">${OBJ[t](a)}</g></svg>`))

// ---------- Social (9:16) ----------
;[['#f6b9aa', '#c1121f'], ['#cfd9e0', '#3b5b73'], ['#f3c6d2', '#d86a86'], ['#e3ecdc', '#2f6f5e']].forEach(([bg, a], i) =>
  write(`social-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${a}" stop-opacity=".55"/></linearGradient></defs>
<rect width="360" height="640" fill="url(#bg)"/><circle cx="180" cy="300" r="46" fill="#fff" fill-opacity=".85"/><path d="M168 278l34 22-34 22z" fill="#111"/>
<circle cx="40" cy="580" r="18" fill="#fff" fill-opacity=".9"/><text x="68" y="587" font-family="Inter,Arial" font-size="18" font-weight="700" fill="#fff">@client${i + 1}</text></svg>`))

// ---------- Avatars ----------
;['#f4b6a6', '#c8d3da', '#e8c9cf', '#d6e4dd'].forEach((c, i) =>
  write(`avatar-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="${c}"/><circle cx="40" cy="32" r="14" fill="#fff" fill-opacity=".8"/><path d="M12 80q0-26 28-26t28 26z" fill="#fff" fill-opacity=".8"/></svg>`))

console.log('Images générées dans', OUT)
