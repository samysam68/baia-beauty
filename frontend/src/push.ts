// Notifications push du navigateur via OneSignal (nécessite un compte OneSignal : ONESIGNAL_APP_ID / ONESIGNAL_API_KEY dans backend/.env.local).
// Sans configuration, ce module ne fait rien.
type OneSignalApi = {
  init: (o: Record<string, unknown>) => Promise<void>
  login: (id: string) => Promise<void>
  Notifications: { requestPermission: () => Promise<void>; permission: boolean }
}
declare global { interface Window { OneSignalDeferred?: Array<(o: OneSignalApi) => void> } }

let ready: Promise<OneSignalApi> | null = null

export function initPush(appId: string, externalId: string): Promise<OneSignalApi | null> {
  if (!ready) {
    ready = new Promise<OneSignalApi>((resolve) => {
      window.OneSignalDeferred = window.OneSignalDeferred || []
      window.OneSignalDeferred.push(async (OneSignal) => {
        try {
          await OneSignal.init({ appId, allowLocalhostAsSecureOrigin: true, serviceWorkerPath: '/OneSignalSDKWorker.js', notifyButton: { enable: false } })
          await OneSignal.login(externalId)
        } catch { /* domaine non autorisé dans OneSignal, etc. */ }
        resolve(OneSignal)
      })
      const s = document.createElement('script')
      s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'
      s.defer = true
      s.onerror = () => { ready = null }
      document.head.appendChild(s)
    })
  }
  return ready.catch(() => null)
}

/** Demande l'autorisation d'afficher des notifications (à appeler depuis un clic). */
export async function enablePush(): Promise<boolean> {
  const os = await (ready ?? Promise.resolve(null))
  if (!os) return false
  try { await os.Notifications.requestPermission(); return os.Notifications.permission } catch { return false }
}
export const pushAvailable = () => ready !== null
