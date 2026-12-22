import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath, URL} from 'node:url'
import {db} from './db.mjs'
const calculationOnly = process.argv.includes('--calculation-only')
const client = await db().connect()
try {
  await client.query('BEGIN')
  await client.query('CREATE TABLE IF NOT EXISTS "Footprint Packaging" (sheet text, row_no integer, cells jsonb NOT NULL, formulas jsonb NOT NULL, PRIMARY KEY(sheet,row_no))')
  if (calculationOnly) await client.query('DELETE FROM "Footprint Packaging" WHERE sheet=$1', ['Calculation FY 2025-26'])
  const child = spawn('python', [fileURLToPath(new URL('./read-footprint.py',import.meta.url)), process.argv[2], ...(calculationOnly ? ['--calculation-only'] : [])], {stdio:['ignore','pipe','inherit']})
  const done = new Promise(resolve => child.on('close',resolve))
  const batch = []
  async function flush(){
    await client.query(`INSERT INTO "Footprint Packaging" SELECT r->>0,(r->>1)::int,r->2,r->3 FROM jsonb_array_elements($1) r`, ['['+batch.join(',')+']'])
    batch.length=0
  }
  for await (const line of createInterface({input:child.stdout})){
    batch.push(line)
    if(batch.length===1500) await flush()
  }
  if(await done !== 0) throw Error('Workbook read failed')
  if(batch.length) await flush()
  const {rows}=await client.query(`select sheet, count(*),count(*) filter(where formulas <> '{}') calculated from "Footprint Packaging" group by sheet`)
  console.log(rows)
  const required = calculationOnly ? ['Calculation FY 2025-26'] : ['BOM', 'Calculation', 'Sales Statewise']
  if (!required.every(sheet => rows.some(row => row.sheet === sheet))) throw Error('Missing sheets')
  console.log((await client.query(`select sheet,cells->>'U' fy,count(*),sum(case when (cells->>k) ~ '^[0-9.-]+$' then (cells->>k)::numeric end) from "Footprint Packaging", lateral (select case sheet when 'BOM' then 'R' else 'O' end k) a where row_no>case sheet when 'BOM' then 3 else 2 end group by 1,2 limit 10`)).rows)
  await client.query('COMMIT')
} finally { client.release(true) }
