/*
 * Serveur temps réel BAIA (Socket.io).
 *  - /staff  : back-office (authentifié par un JWT signé par Symfony) → reçoit order:created, order:updated,
 *              stock:changed, product:changed et le nombre de visiteurs en ligne.
 *  - /public : boutique (anonyme) → sert uniquement à compter les visiteurs en ligne.
 *  - POST /emit : appelé par Symfony (secret partagé) pour diffuser un évènement aux salles.
 */
const http = require('node:http')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { Server } = require('socket.io')

// Secret partagé avec Symfony (backend/.env.local → REALTIME_SECRET)
function loadSecret() {
  if (process.env.REALTIME_SECRET) return process.env.REALTIME_SECRET
  for (const f of [path.join(__dirname, '..', 'realtime.env'), path.join(__dirname, '..', 'backend', '.env.local')]) {
    try {
      const m = fs.readFileSync(f, 'utf8').match(/^REALTIME_SECRET=(.+)$/m)
      if (m) return m[1].trim()
    } catch { /* fichier absent */ }
  }
  return ''
}
const SECRET = loadSecret()
const PORT = Number(process.env.PORT || 3001)
// Origines autorisées pour Socket.io (ALLOWED_ORIGINS = expression régulière ; par défaut : localhost uniquement)
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGINS ? new RegExp(process.env.ALLOWED_ORIGINS) : /^https?:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?$/
if (!SECRET) { console.error('REALTIME_SECRET manquant (backend/.env.local)'); process.exit(1) }

const b64 = (b) => Buffer.from(b).toString('base64url')
function verifyJwt(token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return null
  const sig = crypto.createHmac('sha256', SECRET).update(`${parts[0]}.${parts[1]}`).digest()
  const given = Buffer.from(parts[2], 'base64url')
  if (sig.length !== given.length || !crypto.timingSafeEqual(sig, given)) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return payload.exp && payload.exp > Date.now() / 1000 ? payload : null
  } catch { return null }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"ok":true}') }
  if (req.method === 'POST' && req.url === '/emit') {
    const given = Buffer.from(String(req.headers['x-internal-secret'] || ''))
    const want = Buffer.from(SECRET)
    if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) { res.writeHead(403); return res.end() }
    let body = ''
    req.on('data', (c) => { body += c; if (body.length > 2_000_000) req.destroy() })
    req.on('end', () => {
      try {
        const { event, data, room } = JSON.parse(body)
        if (typeof event === 'string' && /^[a-z]+:[a-z]+$/.test(event)) staff.to(room === 'staff' ? 'staff' : 'staff').emit(event, data)
        res.writeHead(204); res.end()
      } catch { res.writeHead(400); res.end() }
    })
    return
  }
  res.writeHead(404); res.end()
})

const io = new Server(server, { path: '/socket.io', cors: { origin: (o, cb) => cb(null, !o || ALLOWED_ORIGIN.test(o)), credentials: true }, maxHttpBufferSize: 1e5 })
const staff = io.of('/staff')
const pub = io.of('/public')

staff.use((socket, next) => {
  const user = verifyJwt(socket.handshake.auth && socket.handshake.auth.token)
  if (!user) return next(new Error('unauthorized'))
  socket.data.user = user
  next()
})

let online = 0
let timer = null
const announce = () => { if (!timer) timer = setTimeout(() => { timer = null; staff.to('staff').emit('visitors:online', { online }) }, 400) }

staff.on('connection', (socket) => {
  socket.join('staff')
  socket.emit('visitors:online', { online })
})
pub.on('connection', (socket) => {
  online++; announce()
  socket.on('disconnect', () => { online = Math.max(0, online - 1); announce() })
})

server.listen(PORT, '127.0.0.1', () => console.log(`Socket.io BAIA prêt sur http://127.0.0.1:${PORT}`))
void b64
