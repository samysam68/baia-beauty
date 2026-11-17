import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import { useLang } from '../hooks/useMoney'
import { useDb } from '../db/store'
import { useSeo } from '../seo'
import './Editorial.css'

const CATS = ['brand', 'tutorial', 'trend', 'guide'] as const

export function EditorialList() {
  const { t } = useTranslation()
  const db = useDb()
  const { tr } = useLang()
  const [params, setParams] = useSearchParams()
  const cat = CATS.find((c) => c === params.get('cat')) ?? null
  useSeo({ title: `${t('editorial.title')} | ${db.settings.shopName}`, description: t('editorial.text') })
  const posts = db.posts.filter((p) => p.published && (!cat || p.category === cat))
  return (
    <div className="container page">
      <Crumbs items={[{ label: t('editorial.title') }]} />
      <h1 className="page__title">{t('editorial.title')}</h1>
      <p className="page__sub">{t('editorial.text')}</p>
      <div className="insp" role="tablist" aria-label={t('editorial.title')}>
        <button role="tab" aria-selected={!cat} className={!cat ? 'is-on' : ''} onClick={() => setParams({})}><strong>{t('editorial.all')}</strong></button>
        {CATS.map((c) => (
          <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'is-on' : ''} onClick={() => setParams({ cat: c })}>
            <strong>{t(`editorial.cat.${c}`)}</strong><span>{t(`editorial.desc.${c}`)}</span>
          </button>
        ))}
      </div>
      <div className="grid3" style={{ marginTop: 'var(--space-6)' }}>
        {posts.map((a) => (
          <Link to={`/editorial/${a.id}`} className="post" key={a.id}>
            <img src={a.img} alt="" loading="lazy" />
            <small>{t(`editorial.cat.${a.category}`)} · {a.date.slice(0, 10)}</small>
            <h2>{tr(a.title)}</h2>
            <p>{tr(a.excerpt)}</p>
            <span className="link-accent">{t('common.readMore')}</span>
          </Link>
        ))}
      </div>
      {posts.length === 0 && <p className="muted">{t('editorial.empty')}</p>}
    </div>
  )
}

export function EditorialPost() {
  const { t } = useTranslation()
  const { tr } = useLang()
  const { id } = useParams()
  const db = useDb()
  const post = db.posts.find((a) => a.id === Number(id) && a.published)
  useSeo({ title: post ? `${tr(post.title)} | ${db.settings.shopName}` : db.settings.shopName, description: post ? tr(post.excerpt) : undefined, image: post?.img, type: 'article', noindex: !post })
  if (!post) return <div className="container empty"><h2>{t('notFound.title')}</h2><Link to="/editorial" className="btn btn-primary">{t('editorial.back')}</Link></div>
  return (
    <div className="container page article">
      <Crumbs items={[{ label: t('editorial.title'), to: '/editorial' }, { label: tr(post.title) }]} />
      <small>{t(`editorial.cat.${post.category}`)} · {post.date.slice(0, 10)}</small>
      <h1 className="page__title">{tr(post.title)}</h1>
      <img className="article__img" src={post.img} alt="" />
      <div className="article__body">{tr(post.body).split(/\n{2,}/).map((x, i) => <p key={i} style={{ whiteSpace: 'pre-line' }}>{x}</p>)}</div>
      <Link to="/editorial" className="link-accent">← {t('editorial.back')}</Link>
    </div>
  )
}
