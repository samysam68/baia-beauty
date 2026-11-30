import SeoPage from './pages/SeoConfig'
import MailPage from './pages/MailConfig'
import { FaqAdmin, MessagesAdmin, PagesAdmin, TeamAdmin } from './pages/ContentAdmin'
import { Route, Routes } from 'react-router-dom'
import './admin.css'
import AdminLayout from './AdminLayout'
import { AuthProvider, RequireAuth, RequireSection } from './auth'
import Activity from './pages/Activity'
import HomeEditor from './pages/HomeEditor'
import { BrandsPage, CategoriesPage, SubcategoriesPage, HeroPage, PostsPage, PromosPage, SamplesPage, ShippingPage, SocialPage, BrandNewsPage } from './pages/CrudPages'
import Customers from './pages/Customers'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Mailing from './pages/Mailing'
import { OrderDetail, OrderNew, OrdersList, PrintPage } from './pages/Orders'
import { ProductForm, ProductsList } from './pages/Products'
import Profile from './pages/Profile'
import Reviews from './pages/Reviews'
import Sms from './pages/Sms'
import Settings from './pages/Settings'
import Users from './pages/Users'
import { ToastProvider } from './ui'
import type { Section } from './auth'
import type { ReactNode } from 'react'

const S = ({ s, children }: { s: Section; children: ReactNode }) => <RequireSection section={s}>{children}</RequireSection>

/** Tout le back-office (/admin/*) : connexion obligatoire sauf /admin/login. */
export default function AdminApp() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="login" element={<Login />} />
          <Route path="print/:kind/:id?" element={<RequireAuth><S s="orders"><PrintPage /></S></RequireAuth>} />
          <Route element={<RequireAuth><AdminLayout /></RequireAuth>}>
            <Route index element={<S s="dashboard"><Dashboard /></S>} />
            <Route path="orders" element={<S s="orders"><OrdersList /></S>} />
            <Route path="orders/new" element={<S s="orders"><OrderNew /></S>} />
            <Route path="orders/:id" element={<S s="orders"><OrderDetail /></S>} />
            <Route path="products" element={<S s="products"><ProductsList /></S>} />
            <Route path="products/:id" element={<S s="productsEdit"><ProductForm /></S>} />
            <Route path="categories" element={<S s="catalog"><CategoriesPage /></S>} />
            <Route path="subcategories" element={<S s="catalog"><SubcategoriesPage /></S>} />
            <Route path="brands" element={<S s="catalog"><BrandsPage /></S>} />
            <Route path="samples" element={<S s="catalog"><SamplesPage /></S>} />
            <Route path="customers" element={<S s="customers"><Customers /></S>} />
            <Route path="promos" element={<S s="marketing"><PromosPage /></S>} />
            <Route path="mailing" element={<S s="marketing"><Mailing /></S>} />
            <Route path="home" element={<S s="marketing"><HomeEditor /></S>} />
            <Route path="hero" element={<S s="marketing"><HeroPage /></S>} />
            <Route path="posts" element={<S s="marketing"><PostsPage /></S>} />
            <Route path="brand-news" element={<S s="marketing"><BrandNewsPage /></S>} />
            <Route path="social" element={<S s="marketing"><SocialPage /></S>} />
            <Route path="reviews" element={<S s="marketing"><Reviews /></S>} />
            <Route path="sms" element={<S s="marketing"><Sms /></S>} />
            <Route path="shipping" element={<S s="shipping"><ShippingPage /></S>} />
            <Route path="users" element={<S s="users"><Users /></S>} />
            <Route path="mail" element={<S s="mail"><MailPage /></S>} />
            <Route path="pages" element={<S s="marketing"><PagesAdmin /></S>} />
            <Route path="faq" element={<S s="marketing"><FaqAdmin /></S>} />
            <Route path="team" element={<S s="marketing"><TeamAdmin /></S>} />
            <Route path="messages"element={<S s="marketing"><MessagesAdmin /></S>} />
            <Route path="seo" element={<S s="seo"><SeoPage /></S>} />
            <Route path="settings" element={<S s="settings"><Settings /></S>} />
            <Route path="activity" element={<S s="activity"><Activity /></S>} />
            <Route path="profile" element={<Profile />} />
            <Route path="*" element={<div className="card"><p>Page introuvable.</p></div>} />
          </Route>
        </Routes>
      </ToastProvider>
    </AuthProvider>
  )
}
