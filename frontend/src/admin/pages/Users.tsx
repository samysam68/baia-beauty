import { useState } from 'react'
import { remove, upsert, useDb } from '../../db/store'
import type { AdminUser, Role } from '../../db/types'
import { ApiError } from '../../api'
import { ROLE_LABEL, useAuth } from '../auth'
import { fmtDateTime } from '../csv'
import { Badge, DataTable, Field, Modal, PageHead, Toggle, useConfirm, useToast } from '../ui'

const ROLES: Role[] = ['superadmin', 'admin', 'manager']
const ROLE_DESC: Record<Role, string> = {
  superadmin: 'Tout : utilisateurs, rôles, paramètres, suppression de commandes.',
  admin: 'Produits, commandes, promos, contenu, clients, livraison, statistiques.',
  manager: 'Commandes et stock uniquement (+ dashboard).',
}

export default function UsersPage() {
  const db = useDb()
  const { user: me } = useAuth()
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const [edit, setEdit] = useState<(Partial<AdminUser> & { password?: string }) | null>(null)
  const [err, setErr] = useState<Record<string, string>>({})

  const supers = db.adminUsers.filter((u) => u.role === 'superadmin' && u.active)

  const save = async () => {
    if (!edit) return
    const e: Record<string, string> = {}
    if (!edit.name?.trim()) e.name = 'Nom requis'
    if (!edit.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(edit.email)) e.email = 'E-mail invalide'
    else if (db.adminUsers.some((u) => u.email.toLowerCase() === edit.email!.trim().toLowerCase() && u.id !== edit.id)) e.email = 'E-mail déjà utilisé'
    if (!edit.id && (edit.password ?? '').length < 12) e.password = '12 caractères minimum (majuscule, minuscule, chiffre, symbole)'
    if (edit.id && edit.password && edit.password.length < 12) e.password = '12 caractères minimum (majuscule, minuscule, chiffre, symbole)'
    const wasSuper = db.adminUsers.find((u) => u.id === edit.id)?.role === 'superadmin'
    if (edit.id && wasSuper && (edit.role !== 'superadmin' || !edit.active) && supers.length <= 1) e.role = 'Il doit rester au moins un super administrateur actif'
    if (edit.id === me?.id && (!edit.active || edit.role !== me?.role)) e.role = 'Vous ne pouvez pas modifier votre propre rôle ou désactiver votre compte'
    setErr(e)
    if (Object.keys(e).length) return
    const patch: Partial<AdminUser> = { name: edit.name!.trim(), email: edit.email!.trim().toLowerCase(), phone: edit.phone?.trim() || undefined, role: edit.role ?? 'manager', active: edit.active ?? true }
    try {
      await upsert('adminUsers', { ...(edit.id ? { id: edit.id } : {}), ...patch, ...(edit.password ? { password: edit.password } : {}) }, patch.name)
      toast(edit.id ? 'Utilisateur mis à jour' : 'Utilisateur créé'); setEdit(null)
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) setErr(e.errors)
    }
  }

  return (
    <>
      <PageHead title="Utilisateurs & rôles" sub="Comptes ayant accès au back-office" actions={<button className="abtn abtn--primary" onClick={() => { setErr({}); setEdit({ role: 'manager', active: true, password: '' }) }}>+ Nouvel utilisateur</button>} />

      <section className="card roles">
        {ROLES.map((r) => <div key={r}><Badge tone={r === 'superadmin' ? 'pink' : r === 'admin' ? 'blue' : 'gray'}>{ROLE_LABEL[r]}</Badge><p>{ROLE_DESC[r]}</p></div>)}
      </section>

      <DataTable rowKey={(u) => u.id} rows={db.adminUsers} pageSize={10} onRowClick={(u) => { setErr({}); setEdit({ ...u, password: '' }) }}
        columns={[
          { key: 'name', label: 'Utilisateur', sort: (u) => u.name, render: (u) => <><strong>{u.name}</strong>{u.id === me?.id && <Badge tone="green">Vous</Badge>}<small className="sub">{u.email}{u.phone ? ` · ${u.phone}` : ''}</small></> },
          { key: 'role', label: 'Rôle', sort: (u) => u.role, render: (u) => <Badge tone={u.role === 'superadmin' ? 'pink' : u.role === 'admin' ? 'blue' : 'gray'}>{ROLE_LABEL[u.role]}</Badge> },
          { key: 'last', label: 'Dernière connexion', sort: (u) => u.lastLoginAt ?? '', render: (u) => (u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—') },
          { key: 'active', label: 'État', render: (u) => <Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'Actif' : 'Désactivé'}</Badge> },
          { key: 'actions', label: '', align: 'right', render: (u) => (
            <span className="row-actions" onClick={(e) => e.stopPropagation()}>
              <button className="abtn" onClick={() => { setErr({}); setEdit({ ...u, password: '' }) }}>Modifier</button>
              {u.id !== me?.id && <button className="abtn abtn--ghost abtn--danger-text" onClick={() => {
                if (u.role === 'superadmin' && supers.length <= 1) return toast('Impossible de supprimer le dernier super administrateur', 'err')
                ask(`Supprimer le compte de ${u.name} ?`, () => { remove('adminUsers', u.id, u.name).then(() => toast('Compte supprimé')).catch(() => undefined) })
              }}>Supprimer</button>}
            </span>) },
        ]} />

      {edit && (
        <Modal title={edit.id ? `Modifier : ${edit.name}` : 'Nouvel utilisateur'} onClose={() => setEdit(null)}
          footer={<><button className="abtn" onClick={() => setEdit(null)}>Annuler</button><button className="abtn abtn--primary" onClick={save}>Enregistrer</button></>}>
          <div className="form-grid">
            <Field label="Nom complet *" error={err.name}><input className="ainput" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={120} /></Field>
            <Field label="E-mail *" error={err.email}><input className="ainput" type="email" value={edit.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} autoComplete="off" /></Field>
            <Field label="Téléphone"><input className="ainput" value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} maxLength={20} /></Field>
            <Field label="Rôle" error={err.role} hint={ROLE_DESC[edit.role ?? 'manager']}><select className="ainput" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
            <Field label={edit.id ? 'Nouveau mot de passe (laisser vide = inchangé)' : 'Mot de passe *'} error={err.password} className="span-2"><input className="ainput" type="password" value={edit.password ?? ''} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="new-password" /></Field>
            <div className="span-2"><Toggle checked={edit.active ?? true} onChange={(v) => setEdit({ ...edit, active: v })} label="Compte actif (désactivé = connexion impossible)" /></div>
          </div>
        </Modal>
      )}
      {confirmNode}
    </>
  )
}
