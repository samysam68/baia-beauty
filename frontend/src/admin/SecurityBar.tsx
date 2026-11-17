import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from './auth'

/** Rappels de sécurité : expiration de la session (2 h), mot de passe faible, double authentification inactive. */
export default function SecurityBar() {
  const { user } = useAuth()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  if (!user) return null
  const left = user.expiresAt ? Math.max(0, Math.round((new Date(user.expiresAt).getTime() - now) / 60000)) : null
  return (
    <>
      {left !== null && left <= 10 && <p className="secbar secbar--warn" role="status">Votre session expire dans {left} min. Enregistrez votre travail : vous devrez vous reconnecter.</p>}
      {user.weakPassword && <p className="secbar secbar--warn" role="alert">Votre mot de passe ne respecte pas la politique de sécurité (12 caractères minimum, majuscule, minuscule, chiffre et symbole). <Link to="/admin/profile">Le changer maintenant</Link></p>}
      {!user.twoFactor && <p className="secbar" role="note">Protégez votre compte : activez la double authentification (code à 6 chiffres sur votre téléphone). <Link to="/admin/profile">Activer la 2FA</Link></p>}
    </>
  )
}
