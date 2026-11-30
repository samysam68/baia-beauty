import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import ProductCard from '../components/ProductCard'
import { collapseGroups } from '../db/variants'
import { useDb } from '../db/store'
import { seoFor, useSeo } from '../seo'
import './Brands.css'

export function BrandsList() {
  const { t } = useTranslation()
  const db = useDb()
  useSeo({ title: `${t('brands.title')} | ${db.settings.shopName}`, description: t('brands.text') })
  return (
    <div className="container page">
      <Crumbs items={[{ label: t('brands.title') }]} />
      <h1 className="page__title">{t('brands.title')}</h1>
      <p className="page__sub">{t('brands.text')}</p>
      <ul className="brandgrid">
        {db.brands.filter((b) => b.active).map((b) => (
          <li key={b.id}>
            <Link to={`/b/${b.id}`} className="brandtile">
              <img src={b.img} alt="" loading="lazy" />
              <span>{b.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BrandPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const db = useDb()
  const brand = db.brands.find((b) => b.id === Number(id))
  useSeo({ ...(brand ? seoFor('brand', { brand: brand.name }) : { title: `${t('brands.title')} | ${db.settings.shopName}`, description: undefined }), image: brand?.img, noindex: !brand })
  if (!brand) return <div className="container empty"><h2>{t('notFound.title')}</h2><Link className="btn btn-primary" to="/brands">{t('brands.title')}</Link></div>
  const products = collapseGroups(db.products.filter((p) => p.active && p.brandId === brand.id))
  return (
    <div className="container page">
      <Crumbs items={[{ label: t('brands.title'), to: '/brands' }, { label: brand.name }]} />
      <div className="brandhero">
        <img src={brand.img} alt={brand.name} />
      </div>
      <h1 className="page__title" style={{ marginTop: 'var(--space-6)' }}>{brand.name}</h1>
      <h2 className="section__title" style={{ marginTop: 'var(--space-8)' }}>{t('brands.products')}</h2>
      {products.length ? (
        <div className="grid4">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      ) : (
        <p>{t('brands.none')}</p>
      )}
    </div>
  )
}
