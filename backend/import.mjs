import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { basename } from 'node:path'
import ExcelJS from 'exceljs'
import mongoose from 'mongoose'
import { connect, db, decimal, materialFields, monthsFor, normalizeCategory } from './db.mjs'

const source = 'GRN Dump from Apr-Mar 25 - 26'
const targetSource = 'Target Format'
const recycledHeader = 'Final Recycled qty (in MT)'
const headers = ['GRN date', 'GRN Month', 'Vendor Name', 'Vendor Code', 'Vendor Number', 'Final EPR Category', 'Plastic Quantity (in MT)', recycledHeader]
const [file] = process.argv.slice(2)
if (!file) throw new Error('Usage: npm run import -- path/to/workbook.xlsx')

const hash = createHash('sha256')
for await (const chunk of createReadStream(file)) hash.update(chunk)
const version = hash.digest('hex') + ':5'
function read(cell) {
  if (cell.type === ExcelJS.ValueType.Formula) return cell.result ?? null
  const value = cell.value
  if (value && typeof value === 'object' && ('formula' in value || 'sharedFormula' in value)) return value.result ?? null
  return value
}
const dateFrom = (value, date1904) => {
  if (value instanceof Date) return Number.isFinite(+value) ? value : null
  if (typeof value === 'number' && value >= 0 && value <= 2958465) {
    return new Date((Math.floor(value) - (date1904 ? 24107 : 25569)) * 86400000)
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value)
    if (Number.isFinite(+date) && date.toISOString().startsWith(value)) return date
  }
  return null
}
const clean = value => value == null ? '' : String(value).trim()
async function readTargets(sheet) {
  let fy
  const rows = new Map()
  const monthName = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })
  for await (const row of sheet) {
    const name = clean(read(row.getCell(1)))
    if (row.number === 1) {
      const match = /^(\d{4})-(\d{2})$/.exec(name)
      if (!match || String(Number(match[1]) + 1).slice(-2) !== match[2]) throw new Error('Target Format has an invalid financial year')
      fy = Number(match[1])
      continue
    }
    if (!name || row.number === 2 || name === 'Total') continue
    const month = monthsFor(fy).find(value => monthName.format(new Date(value + '-01T00:00:00Z')) === name)
    const [target, achieved, categoryI, categoryII, categoryIII] = [2, 3, 4, 5, 6].map(index => {
      const value = read(row.getCell(index))
      return typeof value === 'string' && /^nil$/i.test(value.trim()) ? 0 : value
    })
    if (!month || rows.has(month) || ![target, achieved, categoryI, categoryII, categoryIII].every(Number.isFinite)) {
      throw new Error(`Invalid Target Format month or quantity on row ${row.number}`)
    }
    rows.set(month, { month, target, achieved, categoryI, categoryII, categoryIII })
  }
  if (rows.size !== 12) throw new Error('Target Format must contain 12 monthly records')
  return { fy, rows: monthsFor(fy).map(month => rows.get(month)) }
}
const ids = new Map()
const names = new Map()
function associate(map, key, value) {
  if (!key || !value) return
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(value)
}
const audit = {
  accepted: 0, empty: 0, invalidDate: 0, invalidDateWithQuantity: 0, monthMismatch: 0,
  missing: { plastic: 0, recycled: 0 }, invalid: { plastic: 0, recycled: 0 },
  textZero: { plastic: 0, recycled: 0 }, negative: { plastic: 0, recycled: 0 },
}
function quantity(value, metric) {
  const input = clean(value)
  if (!input) { audit.missing[metric]++; return null }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) { audit.invalid[metric]++; return null }
  try {
    const parsed = decimal(input)
    if (Number(input) === 0 && typeof value === 'string') audit.textZero[metric]++
    if (Number(input) < 0) audit.negative[metric]++
    return parsed
  } catch { audit.invalid[metric]++; return null }
}
await connect()
const datasets = db().collection('datasets')
const next = 'grn_' + randomUUID().replaceAll('-', '')
let published = false
try {
  const active = await datasets.findOne({ _id: 'active' })
  if (active?.version === version) {
    console.log('Workbook is already active. No additional rows imported.')
  } else {
    const collection = db().collection(next)
    const workbook = new ExcelJS.stream.xlsx.WorkbookReader(file, { sharedStrings: 'cache', styles: 'cache', worksheets: 'emit' })
    const periods = new Set()
    let columns
    let materialColumns
    let batch = []
    let minDate
    let maxDate
    let targets
    for await (const sheet of workbook) {
      if (sheet.name === targetSource) { targets = await readTargets(sheet); continue }
      if (sheet.name !== source) { for await (const row of sheet) { void row } continue }
      for await (const row of sheet) {
        if (!columns) {
          const values = row.values.map(clean)
          columns = headers.map(header => values.indexOf(header))
          materialColumns = Object.entries(materialFields).map(([key, header]) => [key, values.indexOf(header)])
          const missing = materialColumns.filter(([, index]) => index < 1).map(([key]) => materialFields[key])
          if (missing.length) throw new Error('Source sheet is missing material columns: ' + missing.join(', '))
          if (columns.some(index => index < 1)) throw new Error('Source sheet is missing required columns')
          if (columns.at(-1) !== 36) throw new Error('Final Recycled qty (in MT) must be in column AJ')
          continue
        }
        if (!row.hasValues) { audit.empty++; continue }
        const [dateValue, monthValue, vendorValue, codeValue, numberValue, categoryValue, plasticValue, recycledValue] = columns.map(index => read(row.getCell(index)))
        const date = dateFrom(dateValue, workbook.properties?.date1904)
        if (!date) {
          audit.invalidDate++
          if (clean(plasticValue) || clean(recycledValue)) audit.invalidDateWithQuantity++
          continue
        }
        const iso = date.toISOString().slice(0, 10)
        const month = date.getUTCMonth() + 1
        const reference = clean(monthValue)
        if (reference && Number(reference) !== month && reference.toLowerCase() !== date.toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toLowerCase()) audit.monthMismatch++
        const fy = date.getUTCFullYear() - Number(month < 4)
        const categoryRaw = clean(categoryValue)
        const vendor = clean(vendorValue) || '(Blank vendor)'
        const code = clean(codeValue)
        const number = clean(numberValue)
        for (const id of [code && 'code:' + code, number && 'number:' + number]) {
          associate(ids, id, vendor)
          associate(names, vendor, id)
        }
        periods.add(fy)
        minDate = !minDate || iso < minDate ? iso : minDate
        maxDate = !maxDate || iso > maxDate ? iso : maxDate
        batch.push({
          line: row.number, date: iso, month: iso.slice(0, 7), fy, vendor, code, number,
          category: normalizeCategory(categoryRaw) || '(Blank category)', categoryRaw,
          material: Object.fromEntries(materialColumns.map(([key, index]) => [key, clean(read(row.getCell(index)))])),
          plastic: quantity(plasticValue, 'plastic'), recycled: quantity(recycledValue, 'recycled'),
        })
        audit.accepted++
        if (batch.length === 3000) { await collection.insertMany(batch); batch = [] }
      }
    }
    if (!columns || !audit.accepted) throw new Error('No valid source rows found')
    if (!targets || !periods.has(targets.fy)) throw new Error('Target Format year does not match the GRN dump')
    if (batch.length) await collection.insertMany(batch)
    await collection.createIndex({ fy: 1, month: 1, category: 1, vendor: 1 })
    await collection.createIndex({ fy: 1, month: 1, line: 1 })
    const metadata = {
      materialDetails: true,
      materialColumns: Object.entries(materialFields),
      recycledHeader,
      targets,
      version, collection: next, filename: basename(file), source, importedAt: new Date(),
      minDate, maxDate, years: [...periods].sort((a, b) => b - a),
      audit: { ...audit,
        idsWithMultipleNames: [...ids.values()].filter(values => values.size > 1).length,
        namesWithMultipleCodesOrNumbers: [...names.values()].filter(values => {
          const list = [...values]
          return ['code:', 'number:'].some(prefix => list.filter(value => value.startsWith(prefix)).length > 1)
        }).length,
      },
    }
    await datasets.replaceOne({ _id: 'active' }, { _id: 'active', ...metadata }, { upsert: true })
    published = true
    console.log(JSON.stringify({ ...metadata, collection: undefined }, null, 2))
  }
} finally {
  if (!published) await db().collection(next).drop().catch(() => {})
  await mongoose.disconnect()
}
