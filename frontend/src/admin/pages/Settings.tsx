import { useState } from 'react'
import { ApiError } from '../../api'
import { resetDb, updateSettings, useDb } from '../../db/store'
import type { Settings } from '../../db/types'
import { useEffect, useState as useS } from 'react'
import { api } from '../../api'
import { Field, PageHead, Toggle, useConfirm, useToast } from '../ui'

function Integrations() {
  const [i, setI] = useS<Record<string, boolean> | null>(null)
  useEffect(() => { api<Record<string, boolean>>('GET', '/api/admin/integrations').then(setI).catch(() => setI(null)) }, [])
  if (!i) return <p className="muted">Chargement…</p>
  const row = (label: string, ok: boolean, okText: string, koText: string) => <div><b>{label}</b><small><span className={ok ? 'tag-ok' : 'tag-ko'}>{ok ? '● ' + okText : '○ ' + koText}</span></small></div>
  return (
    <div className="integ">
      {row('Mercure (notifications)', i.mercure, 'Actif', 'Hub non configuré')}
      {row('Socket.io (données en direct)', i.socketio, 'Actif', 'Non configuré')}
      {row('OneSignal (notifications push)', i.onesignal, 'Configuré', 'Compte OneSignal à renseigner (.env.local)')}
      {row('Twilio (SMS)', i.twilio, 'Identifiants présents', 'Non configuré')}
      {row('Infobip (SMS)', i.infobip, 'Identifiants présents', 'Non configuré')}
      {row('Code OTP affiché (démo)', !i.otpEcho, 'Désactivé (production)', 'ACTIF : à désactiver en production (SMS_ECHO_OTP=0)')}
    </div>
  )
}

export default function SettingsPage() {
  const db = useDb()
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const [s, setS] = useState<Settings>(db.settings)
  const [err, setErr] = useState<Record<string, string>>({})
  const dirty = JSON.stringify(s) !== JSON.stringify(db.settings)

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }))
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, (e.target.value === '' ? 0 : Number(e.target.value)) as never)

  const save = async () => {
    const e: Record<string, string> = {}
    if (!s.shopName.trim()) e.shopName = 'Nom requis'
    if (!s.currency.trim()) e.currency = 'Devise requise'
    if (s.vatRate < 0 || s.vatRate > 100) e.vatRate = 'Entre 0 et 100'
    if (s.freeShippingThreshold < 0) e.freeShippingThreshold = 'Valeur ≥ 0'
    if (s.defaultShippingFee < 0) e.defaultShippingFee = 'Valeur ≥ 0'
    if (!(s.eurRate >= 1)) e.eurRate = 'Taux supérieur ou égal à 1'
    if (s.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.contactEmail)) e.contactEmail = 'E-mail invalide'
    for (const k of ['instagram', 'tiktok', 'facebook'] as const) if (s[k] && !/^https:\/\//.test(s[k])) e[k] = 'Doit commencer par https://'
    setErr(e)
    if (Object.keys(e).length) return toast('Corrigez les champs en erreur', 'err')
    try { await updateSettings({ ...s, shopName: s.shopName.trim(), currency: s.currency.trim() }); toast('Paramètres enregistrés') } catch (e) { if (e instanceof ApiError) setErr(e.errors) }
  }

  return (
    <>
      <PageHead title="Paramètres de la plateforme" sub="Réglages généraux appliqués à la boutique et aux documents imprimés"
        actions={<><button className="abtn" disabled={!dirty} onClick={() => setS(db.settings)}>Annuler</button><button className="abtn abtn--primary" disabled={!dirty} onClick={save}>Enregistrer</button></>} />

      <div className="grid-2 grid-2--wide">
        <div className="stack">
          <section className="card">
            <h2>Boutique</h2>
            <div className="form-grid">
              <Field label="Nom de la boutique" error={err.shopName}><input className="ainput" value={s.shopName} onChange={(e) => set('shopName', e.target.value)} maxLength={60} /></Field>
              <Field label="Devise" error={err.currency}><input className="ainput" value={s.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} maxLength={5} /></Field>
              <Field label="Langue par défaut"><select className="ainput" value={s.defaultLang} onChange={(e) => set('defaultLang', e.target.value as Settings['defaultLang'])}><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></Field>
              <Field label="Préfixe des n° de commande"><input className="ainput" value={s.orderPrefix} onChange={(e) => set('orderPrefix', e.target.value)} maxLength={6} /></Field>
              <div className="span-2"><Toggle checked={s.maintenance} onChange={(v) => set('maintenance', v)} label="Mode maintenance (le site public affiche une page d’attente)" /></div>
            </div>
          </section>

          <section className="card">
            <h2>Commerce</h2>
            <div className="form-grid">
              <Field label="TVA incluse (%)" error={err.vatRate}><input className="ainput" type="number" min={0} max={100} value={s.vatRate} onChange={num('vatRate')} /></Field>
              <Field label="Seuil d’alerte de stock"><input className="ainput" type="number" min={0} value={s.lowStockThreshold} onChange={num('lowStockThreshold')} /></Field>
              <Field label="Taux de change : 1 € = … " error={err.eurRate} hint="Prix en dinars = prix en euros × ce taux, pour les produits importés avec un prix en euros. Enregistrer recalcule tous ces prix."><input className="ainput" type="number" min={1} step={0.1} value={s.eurRate} onChange={num('eurRate')} /></Field>
              <Field label={`Livraison gratuite dès (${s.currency})`} error={err.freeShippingThreshold} hint="Valeur de secours si aucune zone active (voir Livraison)"><input className="ainput" type="number" min={0} value={s.freeShippingThreshold} onChange={num('freeShippingThreshold')} /></Field>
              <Field label={`Frais de livraison par défaut (${s.currency})`} error={err.defaultShippingFee}><input className="ainput" type="number" min={0} value={s.defaultShippingFee} onChange={num('defaultShippingFee')} /></Field>
              <Field label="Code promo de bienvenue (popup newsletter)" className="span-2"><select className="ainput" value={s.welcomePromo} onChange={(e) => set('welcomePromo', e.target.value)}>{db.promos.map((p) => <option key={p.id} value={p.code}>{p.code}</option>)}</select></Field>
            </div>
          </section>

          <section className="card">
            <h2>SMS & vérification du téléphone</h2>
            <div className="form-grid">
              <Field label="Fournisseur SMS" className="span-2" hint="Les identifiants (Twilio / Infobip) se renseignent dans backend/.env.local. Simulation = aucun SMS réel.">
                <select className="ainput" value={s.smsProvider || 'simulation'} onChange={(e) => set('smsProvider', e.target.value)}>
                  <option value="simulation">Simulation (aucun SMS réel)</option><option value="twilio">Twilio</option><option value="infobip">Infobip</option>
                </select>
              </Field>
              <div className="span-2"><Toggle checked={s.smsOnOrder} onChange={(v) => set('smsOnOrder', v)} label="SMS de confirmation à chaque nouvelle commande" /></div>
              <div className="span-2"><Toggle checked={s.smsOnStatus} onChange={(v) => set('smsOnStatus', v)} label="SMS au client quand la commande est confirmée, expédiée, livrée ou annulée" /></div>
              <div className="span-2"><Toggle checked={s.otpCheckout} onChange={(v) => set('otpCheckout', v)} label="Exiger un code SMS (OTP) pour valider une commande sur le site" /></div>
            </div>
          </section>

          <section className="card">
            <h2>Adresse du site</h2>
            <div className="form-grid">
              <Field label="Adresse publique du site" error={err.siteUrl} className="span-2" hint="Ex. https://www.baia.dz — utilisée pour le sitemap et les liens canoniques"><input className="ainput" value={s.siteUrl} onChange={(e) => set('siteUrl', e.target.value)} placeholder="https://www.mon-site.dz" /></Field>
            </div>
            <p className="muted small">Sitemap : <code>/sitemap.xml</code> · Robots : <code>/robots.txt</code> · Titres, descriptions, mots-clés et suivi : menu « Configuration SEO ».</p>
          </section>

          <section className="card">
            <h2>Intégrations temps réel</h2>
            <Integrations />
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <h2>Société & documents (bons de commande / livraison)</h2>
            <div className="form-grid">
              <Field label="Raison sociale" className="span-2"><input className="ainput" value={s.legalName} onChange={(e) => set('legalName', e.target.value)} /></Field>
              <Field label="Adresse" className="span-2"><input className="ainput" value={s.address} onChange={(e) => set('address', e.target.value)} /></Field>
              <Field label="Téléphone"><input className="ainput" value={s.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} /></Field>
              <Field label="E-mail de contact" error={err.contactEmail}><input className="ainput" type="email" value={s.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></Field>
              <Field label="NIF"><input className="ainput" value={s.taxId} onChange={(e) => set('taxId', e.target.value)} /></Field>
              <Field label="Registre de commerce (RC)"><input className="ainput" value={s.tradeRegister} onChange={(e) => set('tradeRegister', e.target.value)} /></Field>
              <Field label="Pied de page des documents" className="span-2"><textarea className="ainput" rows={2} value={s.docFooter} onChange={(e) => set('docFooter', e.target.value)} maxLength={200} /></Field>
            </div>
          </section>

          <section className="card">
            <h2>Réseaux sociaux</h2>
            <div className="form-grid">
              <Field label="Instagram" error={err.instagram} className="span-2"><input className="ainput" value={s.instagram} onChange={(e) => set('instagram', e.target.value)} /></Field>
              <Field label="TikTok" error={err.tiktok} className="span-2"><input className="ainput" value={s.tiktok} onChange={(e) => set('tiktok', e.target.value)} /></Field>
              <Field label="Facebook" error={err.facebook} className="span-2"><input className="ainput" value={s.facebook} onChange={(e) => set('facebook', e.target.value)} /></Field>
            </div>
          </section>

          <section className="card card--danger">
            <h2>Zone sensible</h2>
            <p className="muted">Réinitialise toutes les données de démonstration (produits, commandes, utilisateurs, paramètres) à leur état initial.</p>
            <button className="abtn abtn--danger" onClick={() => ask('Réinitialiser TOUTES les données de démonstration ? Les modifications seront perdues et vous serez déconnecté.', () => { resetDb().then(() => { toast('Données réinitialisées'); setTimeout(() => location.assign('/admin/login'), 800) }).catch(() => undefined) })}>Réinitialiser les données de démo</button>
          </section>
        </div>
      </div>
      {confirmNode}
    </>
  )
}
