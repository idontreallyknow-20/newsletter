// A stand-in for Resend. Nothing leaves the machine: every message is kept in
// memory and written to .local/mail/<n>.html, and GET / lists what was "sent".
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

export async function startLocalMail({ listen = Number(process.env.LOCAL_MAIL_PORT || 4445), dir = path.join(process.cwd(), '.local/mail'), quiet = false } = {}) {
  const sent = []
  fs.mkdirSync(dir, { recursive: true })
  const keep = m => {
    const id = `local_${sent.length + 1}`
    sent.push({ id, ...m })
    fs.writeFileSync(path.join(dir, `${String(sent.length).padStart(3, '0')}.html`), m.html || '')
    if (m.text) fs.writeFileSync(path.join(dir, `${String(sent.length).padStart(3, '0')}.txt`), m.text)
    return { id }
  }
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', c => { body += c })
    req.on('end', () => {
      const send = o => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (req.method === 'GET') return send(sent.map(m => ({ id: m.id, to: m.to, subject: m.subject, headers: m.headers })))
      const json = body ? JSON.parse(body) : {}
      if (req.url.startsWith('/emails/batch')) return send({ data: json.map(keep) })
      if (req.url.startsWith('/emails')) return send(keep(json))
      send({ id: 'local' })
    })
  })
  await new Promise(r => server.listen(listen, '127.0.0.1', r))
  if (!quiet) console.log(`local mailbox on http://127.0.0.1:${listen} (nothing is really sent)`)
  return { sent, server }
}
