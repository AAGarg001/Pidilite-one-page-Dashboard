import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { app } from '../backend/app.mjs'
import { db, insertBatch } from '../backend/db.mjs'

// Exercise PostgreSQL with synthetic data in transaction-local copies only.
const pool = db()
const client = await pool.connect()
const server = app.listen(0, '127.0.0.1')
try {
  await once(server, 'listening')
  await client.query('BEGIN')
  await client.query('CREATE TEMP TABLE "Procured Data metadata" (LIKE procurement."Procured Data metadata" INCLUDING ALL) ON COMMIT DROP')
  await client.query('CREATE TEMP TABLE "Procured Data" (LIKE procurement."Procured Data" INCLUDING ALL) ON COMMIT DROP')
  pool.query = (sql, params) => client.query(sql.replaceAll('procurement.', 'pg_temp.'), params)
  assert.deepEqual(await (await api('years')).json(), [])
  const id = randomUUID()
  await pool.query('INSERT INTO procurement."Procured Data metadata" VALUES ($1, $2, true)', [id, { years: [2025], materialDetails: true }])
  const item = { date: '2025-04-01', month: '2025-04', fy: 2025, vendor: 'Demo', code: '', number: '',
    category: 'Category I', categoryRaw: 'Cat I', material: {materialGroupDescription: 'Group'}, recycled: null }
  await insertBatch(pool, id, ['0.1','0.2','0'].map((plastic,line) => ({...item,line,plastic})))
  async function api(path) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path)
    assert.equal(response.status, 200)
    return response
  }
  assert.deepEqual(await (await api('years')).json(), [2025])
  for (const route of ['summary','pivot']) {
    const data = await (await api(route + '?fy=2025')).json()
    const series = route === 'pivot' ? data.total : data
    assert.deepEqual(series.total, {records:true,plastic:'0.3',recycled:null})
    assert.equal(series.values[1].records, false)
  }
  const materials = await (await api('materials?fy=2025&month=2025-04&metric=plastic&category=Category%20I&search=demo&pageSize=1&page=1')).json()
  assert.equal(materials.count, 2)
  assert.equal(materials.rows[0].line, 1)
  assert.ok((await (await api('export?fy=2025')).arrayBuffer()).byteLength > 1000)
  console.log('PostgreSQL API checks passed')
} finally {
  server.close()
  await client.query('ROLLBACK')
  client.release()
  await pool.end()
}
