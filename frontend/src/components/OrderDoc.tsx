import { useEffect } from 'react'
import type { Order, Settings } from '../db/types'
import Logo from './Logo'
import './OrderDoc.css'

const fmt = (n: number, cur: string) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n).replace(/[  ]/g, ' ')} ${cur}`
const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })

/**
 * Bon de commande (client) ou bon de livraison (livreur) — A4, prêt à imprimer / enregistrer en PDF.
 * Tout le texte est échappé par React (pas de HTML injecté) → pas de XSS via les champs client.
 */
export default function OrderDoc({ order, kind, settings, bare = false }: { order: Order; kind: 'order' | 'delivery'; settings: Settings; bare?: boolean }) {
  const cur = settings.currency
  const isDelivery = kind === 'delivery'
  const title = isDelivery ? 'BON DE LIVRAISON' : 'BON DE COMMANDE'

  useEffect(() => { if (!bare) document.title = `${title} ${order.number}` }, [bare, title, order.number])

  const sheet = (
      <article className="doc">
        <header className="doc__head">
          <div>
            <p className="doc__brand"><Logo tone="marine" height={36} /></p>
            <p>{settings.legalName}</p>
            <p>{settings.address}</p>
            <p>{settings.contactPhone} · {settings.contactEmail}</p>
            <p className="doc__small">NIF : {settings.taxId} · RC : {settings.tradeRegister}</p>
          </div>
          <div className="doc__title">
            <h1>{title}</h1>
            <p><strong>N° {order.number}</strong></p>
            <p>Date : {date(order.date)}</p>
            <p>Mode de paiement : {order.payment === 'cod' ? 'À la livraison' : 'En ligne'}</p>
          </div>
        </header>

        <section className="doc__cols">
          <div className="doc__box">
            <h2>{isDelivery ? 'Destinataire' : 'Client'}</h2>
            <p><strong>{order.customer}</strong></p>
            <p>Tél. : {order.phone}</p>
            {order.email && <p>{order.email}</p>}
            <p>{order.address}</p>
            <p>{order.region}, {order.country === 'DZ' ? 'Algérie' : 'Tunisie'}{order.deliveryType === 'desk' ? ' · Au bureau (point relais)' : ' · À domicile'}</p>
          </div>
          {isDelivery ? (
            <div className="doc__box doc__cod">
              <h2>Montant à encaisser</h2>
              <p className="doc__cod-amount">{order.paid ? fmt(0, cur) : fmt(order.total, cur)}</p>
              <p>{order.paid ? 'Commande déjà réglée' : 'Paiement en espèces à la livraison'}</p>
            </div>
          ) : (
            <div className="doc__box">
              <h2>Statut</h2>
              <p><strong>{({ pending: 'En attente', confirmed: 'Confirmée', shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée', returned: 'Retournée' } as const)[order.status]}</strong></p>
              {order.promo && <p>Code promo : {order.promo}</p>}
              {order.sampleName && <p>Échantillon offert : {order.sampleName}</p>}
            </div>
          )}
        </section>

        <table className="doc__table">
          <thead>
            <tr><th>#</th><th>Désignation</th><th className="r">Qté</th><th className="r">Prix unitaire</th><th className="r">Total</th></tr>
          </thead>
          <tbody>
            {order.items.map((i, idx) => (
              <tr key={idx}>
                <td>{idx + 1}</td>
                <td>
                  <strong>{i.name}</strong> <span className="doc__muted">— {i.brand}</span>
                  {(i.shade || i.size) && <div className="doc__muted">{[i.shade && `Teinte : ${i.shade}`, i.size && `Contenance : ${i.size}`].filter(Boolean).join(' · ')}</div>}
                </td>
                <td className="r">{i.qty}</td>
                <td className="r">{fmt(i.unitPrice, cur)}</td>
                <td className="r">{fmt(i.unitPrice * i.qty, cur)}</td>
              </tr>
            ))}
            {order.sampleName && <tr><td></td><td>Échantillon offert : {order.sampleName}</td><td className="r">1</td><td className="r">—</td><td className="r">0</td></tr>}
          </tbody>
        </table>

        <section className="doc__totals">
          <div><span>Sous-total</span><span>{fmt(order.subtotal, cur)}</span></div>
          {order.discount > 0 && <div><span>Remise {order.promo ? `(${order.promo})` : ''}</span><span>− {fmt(order.discount, cur)}</span></div>}
          <div><span>Livraison</span><span>{order.shipping ? fmt(order.shipping, cur) : 'Gratuite'}</span></div>
          <div className="doc__muted"><span>dont TVA incluse ({settings.vatRate} %)</span><span>{fmt(order.tax, cur)}</span></div>
          <div className="doc__grand"><span>TOTAL TTC</span><span>{fmt(order.total, cur)}</span></div>
        </section>

        {order.notes && <p className="doc__notes"><strong>Instructions du client :</strong> {order.notes}</p>}

        {isDelivery ? (
          <section className="doc__sign">
            <div><p>Le livreur</p><span>Nom / signature</span></div>
            <div><p>Le client</p><span>Colis reçu en bon état — nom, date et signature</span></div>
          </section>
        ) : (
          <section className="doc__sign doc__sign--one">
            <div><p>Cachet et signature</p><span>{settings.legalName}</span></div>
          </section>
        )}

        <footer className="doc__foot">{settings.docFooter}</footer>
      </article>
  )

  if (bare) return sheet
  return (
    <div className="doc-page">
      <div className="doc-toolbar">
        <button className="btn btn-primary" onClick={() => window.print()}>Imprimer / Enregistrer en PDF</button>
        <button className="btn chip" onClick={() => window.close()}>Fermer</button>
      </div>
      {sheet}
    </div>
  )
}
