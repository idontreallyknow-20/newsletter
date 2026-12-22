// A stand-in for Neon's HTTP SQL endpoint, backed by PGlite (Postgres in
// WebAssembly). It lets the whole site run on a laptop with no database
// account: start it, point DATABASE_LOCAL_ENDPOINT at it, and every query the
// app makes goes to a throwaway database in memory (or in LOCAL_DB_DIR).
import http from 'node:http'
import { PGlite, types } from '@electric-sql/pglite'

const port = Number(process.env.LOCAL_DB_PORT || 4444)

// Neon returns every value as text and the client parses it, so hand back the raw strings.
const parsers = Object.fromEntries(Object.values(types).filter(n => typeof n === 'number').map(n => [n, v => v]))

export async function startLocalDb({ dir = process.env.LOCAL_DB_DIR, listen = port, quiet = false } = {}) {
  const pg = await PGlite.create(dir || undefined)
  const run = async ({ query, params = [] }, arrayMode) => {
    const r = await pg.query(query, params, { rowMode: arrayMode ? 'array' : 'object', parsers })
    return {
      command: query.trim().split(/\s+/)[0].toUpperCase(),
      rowCount: r.affectedRows || r.rows.length,
      rows: r.rows, rowAsArray: arrayMode,
      fields: r.fields.map(f => ({ name: f.name, dataTypeID: f.dataTypeID, tableID: 0, columnID: 0, dataTypeSize: -1, dataTypeModifier: -1, format: 'text' })),
    }
  }
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', c => { body += c })
    req.on('end', async () => {
      const arrayMode = req.headers['neon-array-mode'] === 'true'
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      try {
        const json = JSON.parse(body)
        if (json.queries) {
          const results = []
          await pg.query('BEGIN')
          try { for (const q of json.queries) results.push(await run(q, arrayMode)); await pg.query('COMMIT') } catch (e) { await pg.query('ROLLBACK'); throw e }
          return send(200, { results })
        }
        send(200, await run(json, arrayMode))
      } catch (e) {
        send(400, { message: e.message, code: e.code, severity: 'ERROR', detail: e.detail, constraint: e.constraint })
      }
    })
  })
  await new Promise(r => server.listen(listen, '127.0.0.1', r))
  if (!quiet) console.log(`local database on http://127.0.0.1:${listen}/sql`)
  return { pg, server }
}
