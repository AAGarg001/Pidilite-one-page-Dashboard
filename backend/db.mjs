import { URL } from 'node:url'
import 'dotenv/config'
import pg from 'pg'

let pool
export function db() {
  if (pool) return pool
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('DATABASE_URL is missing.'), { status: 503 })
  const url = new URL(process.env.DATABASE_URL)
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Expected a PostgreSQL DATABASE_URL')
  if (url.hostname.endsWith('.neon.tech')) url.searchParams.set('sslmode', 'verify-full')
  pool = new pg.Pool({
    connectionString: url.href, max: 4, connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 10000, enableChannelBinding: true, allowExitOnIdle: true,
  })
  pool.on('error', error => console.error('Idle PostgreSQL connection failed', error.code))
  return pool
}
export const connect = () => db().query('SELECT 1')

export const monthsFor = fy => Array.from({ length: 12 }, (_, index) => {
  const month = (index + 3) % 12 + 1
  return `${fy + Number(month < 4)}-${String(month).padStart(2, '0')}`
})
export const categories = ['Category I', 'Category II', 'Category III']
const categoryAliases = new Map([
  ['Cat I', 'Category I'], ['Cat II', 'Category II'], ['Cat III', 'Category III'],
  ['II', 'Category II'], ['III', 'Category III'],
])
export const normalizeCategory = category => categoryAliases.get(category) ?? category
export const displayCategory = category => {
  const normalized = normalizeCategory(category)
  return categories.includes(normalized) ? normalized : 'Other / uncategorized'
}
export const measures = ['plastic', 'recycled']

export const materialFields = {
  materialCode: 'Material Code',
  materialDescription: 'Material Description',
  plant: 'Plant',
  grNumber: 'GR Number',
  uom: 'Uom',
  grQuantity: 'GR Qty.',
  materialGroupDescription: 'Material Group Description',
  pmCategory: 'PM CATEGORY',
}

export async function insertBatch(client, next, rows) {
  await client.query(`
    INSERT INTO procurement."Procured Data"
      (dataset_id, line, grn_date, month, fy, vendor, code, number, category, category_raw, material, plastic, recycled)
    SELECT $1, line, date, month, fy, vendor, code, number, category, "categoryRaw", material, plastic, recycled
    FROM jsonb_to_recordset($2::jsonb) AS r(
      line int, date date, month text, fy int, vendor text, code text, number text,
      category text, "categoryRaw" text, material jsonb, plastic numeric, recycled numeric)
  `, [next, JSON.stringify(rows)])
}
