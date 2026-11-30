import { AboutPage, ContactPage, FaqPage } from './pages/Content'
import Socials from './pages/Socials'
import Maison from './pages/Maison'
import TeamPage from './pages/Team'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { loadPublic, useReady } from './db/store'
import { CartProvider } from './hooks/useCart'
import { StoreProvider } from './hooks/useStore'
import Account from './pages/Account'
import { BrandPage, BrandsList } from './pages/Brands'
import Cart from './pages/Cart'
import Checkout, { OrderSlip, OrderSuccess } from './pages/Checkout'
import { EditorialList, EditorialPost } from './pages/Editorial'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import Product from './pages/Product'
import Shop from './pages/Shop'

// Le back-office est chargé à part (code splitting) : il n'alourdit pas la boutique.
const AdminApp = lazy(() => import('./admin/AdminApp'))

/** Attend le catalogue réel (API → MySQL) avant d'afficher le site. */
function Boot({ children }: { children: ReactNode }) {
  const { publicReady } = useReady()
  const [down, setDown] = useState(false)
  useEffect(() => { loadPublic().catch(() => setDown(true)) }, [])
  if (publicReady) return children
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}>
      {down ? (
        <div><h1>Service momentanément indisponible</h1><p>Le serveur ne répond pas. Vérifiez qu'il est démarré puis <button className="btn chip" onClick={() => location.reload()}>réessayer</button></p></div>
      ) : <p>Chargement…</p>}
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <CartProvider>
        <Boot>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="shop" element={<Shop />} />
              <Route path="c/:cat" element={<Shop />} />
              <Route path="new" element={<Shop mode="new" />} />
              <Route path="search" element={<Shop mode="search" />} />
              <Route path="p/:id" element={<Product />} />
              <Route path="brands" element={<BrandsList />} />
              <Route path="b/:id" element={<BrandPage />} />
              <Route path="editorial" element={<EditorialList />} />
              <Route path="editorial/:id" element={<EditorialPost />} />
              <Route path="cart" element={<Cart />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="order/success" element={<OrderSuccess />} />
              <Route path="account" element={<Account />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="contact" element={<ContactPage />} />
              <Route path="faq" element={<FaqPage />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="reseaux" element={<Socials />} />
              <Route path="maison" element={<Maison />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="order/slip/:id" element={<OrderSlip />} />
            <Route path="admin/*" element={<Suspense fallback={<p style={{ padding: 24 }}>Chargement…</p>}><AdminApp /></Suspense>} />
          </Routes>
        </BrowserRouter>
        </Boot>
      </CartProvider>
    </StoreProvider>
  )
}
