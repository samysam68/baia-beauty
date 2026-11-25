import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './styles/global.css'
import App from './App.tsx'

/* Image externe introuvable ou bloquée par son hébergeur : on affiche l'image BAÏA par défaut au lieu d'une image cassée. */
document.addEventListener('error', (e) => {
  const img = e.target
  if (img instanceof HTMLImageElement && !img.dataset.fallback && /^https?:\/\//i.test(img.src) && !img.src.startsWith(location.origin)) {
    img.dataset.fallback = '1'
    img.srcset = ''
    img.src = '/brand/placeholder.png'
  }
}, true)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
