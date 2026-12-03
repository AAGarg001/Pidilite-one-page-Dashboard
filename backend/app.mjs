import express from 'express'
import ExcelJS from 'exceljs'
import { z } from 'zod'
import { fileURLToPath, URL } from 'node:url'
import Decimal from 'decimal.js'
import { connect, db, categories, categoryMatch, displayCategory, measures, monthsFor } from './db.mjs'

Decimal.set({ precision: 34 })
export const app = express()
app.disable('x-powered-by')
app.use('/api', async (req, res, next) => {
  await connect()
  next()
})
const fit = z.coerce.number().int().min(1900).max(9998)
const searchFilter = z.string().max(300).optional()
const vendorFilter = z.string().max(300).optional()
const categoryFilter = z.enum([...categories, 'Other / uncategorized']).optional()
const periodFields = { fy: fit, from: z.string().optional(), to: z.string().optional() }
function periodMonths({ fy, from, to }) {
  const months = monthsFor(fy)
  const start = from ? months.indexOf(from) : 0
  const end = to ? months.indexOf(to) : months.length - 1
  return start >= 0 && end >= start ? months.slice(start, end + 1) : []
}
const filters = z.object({
  ...periodFields, group: z.enum(['vendor', 'category']).default('vendor'),
  metric: z.enum(['plastic', 'recycled', 'both']).default('recycled'),
  vendor: vendorFilter, search: searchFilter,
  category: categoryFilter,
  month: z.string().optional(),
  sort: z.enum(['name', 'asc', 'desc']).default('name'),
  page: z.coerce.number().int().min(0).max(10000).default(0),
}).refine(options => {
  const months = periodMonths(options)
  return months.length > 0 && (!options.month || months.includes(options.month))
}, { path: ['month'] })
const cache = new Map()
async function dataset() {
  const record = await db().collection('datasets').findOne({ _id: 'active' })
  if (!record) throw Object.assign(new Error('Import the workbook to initialize the dashboard.'), { status: 503 })
  return record
}/*  */
async function facts(record, fy) {
  if (!record.years.includes(fy)) throw Object.assign(new Error('Financial year unavailable'), { status: 404 })
  const key = record.collection + ':' + fy
  if (!cache.has(key)) {
    if (cache.size >= 12) cache.delete(cache.keys().next().value)
    const metrics = Object.fromEntries(measures.flatMap(metric => [
      [metric, { $sum: '$' + metric }],
      [metric + 'Count', { $sum: { $cond: [{ $ne: ['$' + metric, null] }, 1, 0] } }],
    ]))
    const request = db().collection(record.collection).aggregate([
      { $match: { fy } },
      { $group: { _id: { month: '$month', vendor: '$vendor', category: '$category',
        materialGroup: { $ifNull: ['$material.materialGroupDescription', ''] } }, ...metrics } },
    ]).toArray()
    cache.set(key, request)
    request.catch(() => { if (cache.get(key) === request) cache.delete(key) })
  }
  return cache.get(key)
}
const empty = () => ({ records: false, plastic: null, recycled: null })
function append(target, source) {
  target.records = true
  for (const metric of measures) {
    const value = source[metric]
    if (value == null) continue
    target[metric] = (target[metric] || new Decimal(0)).plus(value.toString())
  }
}
function serialize(pair) {
  return { records: pair.records, ...Object.fromEntries(measures.map(metric => [metric, pair[metric]?.toString() ?? null])) }
}
function group(rows, key) {
  const index = new Map()
  for (const row of rows) {
    const name = key(row._id)
    if (!index.has(name)) index.set(name, [])
    index.get(name).push(row)
  }
  return index
}
function sum(rows) {
  const result = empty()
  for (const row of rows) {
    append(result, Object.fromEntries(measures.map(metric => {
      const value = row[metric]
      return [metric, row[metric + 'Count'] ? value.toString() : null]
    })))
  }
  return serialize(result)
}
function series(rows, months) {
  const monthly = group(rows, id => id.month)
  return { values: months.map(month => sum(monthly.get(month) || [])), total: sum(rows) }
}
const matchesVendor = (vendor, search) => vendor.toLowerCase().includes(search.toLowerCase())
function buildPivot(rows, months, options) {
  const selected = rows.filter(({ _id: id }) =>
    months.includes(id.month) &&
    (!options.vendor || options.vendor === id.vendor) &&
    (!options.category || options.category === displayCategory(id.category)) &&
    (!options.search || matchesVendor(id.vendor, options.search)))
  const key = id => options.group === 'vendor' ? id.vendor : displayCategory(id.category)
  const entries = [...group(selected, key)].map(([name, items]) => ({
    name, ...series(items, months),
    ...(options.group === 'category' && {
      children: [...group(items, id => id.vendor)].sort(([a], [b]) => a.localeCompare(b))
        .map(([vendor, items]) => ({ name: vendor, ...series(items, months) })),
    }),
  }))
  const sortMetric = options.metric === 'both' ? 'plastic' : options.metric
  entries.sort((a, b) => {
    if (options.sort !== 'name') {
      const x = a.total[sortMetric]
      const y = b.total[sortMetric]
      if (x == null && y != null) return 1
      if (x != null && y == null) return -1
      if (x != null && y != null) {
        const order = new Decimal(x).cmp(y) * (options.sort === 'asc' ? 1 : -1)
        if (order) return order
      }
    }
    return a.name.localeCompare(b.name)
  })
  return { entries, total: series(selected, months) }
}
app.get('/api/years', async (req, res) => {
  const { years } = await dataset()
  res.json(years)
})
app.get('/api/summary', async (req, res) => {
  const options = z.object({ ...periodFields, ytd: z.literal('1').optional() })
    .refine(value => periodMonths(value).length > 0).parse(req.query)
  const { fy } = options
  const record = await dataset()
  const allRows = await facts(record, fy)
  let months = periodMonths(options)
  if (options.ytd) {
    const observed = new Set(allRows.map(row => row._id.month))
    const lastMonth = months.findLastIndex(month => observed.has(month))
    if (lastMonth >= 0) months = months.slice(0, lastMonth + 1)
  }
  const rows = allRows.filter(row => months.includes(row._id.month))
  const byCategory = group(rows, id => displayCategory(id.category))
  const ordered = [...categories, 'Other / uncategorized']
  const byVendor = [...group(rows, id => id.vendor)].map(([name, items]) => ({ name, ...series(items, months) }))
  const top = Object.fromEntries(measures.map(metric => [metric,
    byVendor.filter(row => row.total[metric] != null).sort((a, b) =>
      new Decimal(b.total[metric]).cmp(a.total[metric]) || a.name.localeCompare(b.name)).slice(0, 10),
  ]))
  const { version, filename, source, importedAt, minDate, maxDate, audit, recycledHeader, targets } = record
  const materialGroups = record.materialDetails ? [...group(rows, id => id.materialGroup)].map(([name, items]) => ({
    name, total: sum(items),
    vendors: [...group(items, id => id.vendor)].map(([name, items]) => ({ name, total: sum(items) })),
  })) : []
  res.json({
    months, ...series(rows, months), categories: ordered.map(name => ({ name, total: sum(byCategory.get(name) || []) })),
    other: [...group(byCategory.get(ordered[3]) || [], id => id.category)].map(([name, items]) => ({ name, total: sum(items) })),
    top, materialGroups, ...(targets?.fy === fy && { targets: targets.rows.filter(row => months.includes(row.month)) }),
    metadata: { version, filename, source, importedAt, minDate, maxDate, audit, recycledHeader },
  })
})
const materialQuery = z.object({
  fy: fit,
  month: z.string(),
  metric: z.enum(measures),
  vendor: vendorFilter,
  search: searchFilter,
  category: categoryFilter,
  page: z.coerce.number().int().min(0).max(10000).default(0),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
}).refine(({ fy, month }) => monthsFor(fy).includes(month))

app.get('/api/materials', async (req, res) => {
  const { fy, month, metric, page, pageSize, vendor, search, category } = materialQuery.parse(req.query)
  const record = await dataset()
  if (!record.years.includes(fy)) return res.status(404).json({ error: 'Financial year unavailable' })
  if (!record.materialDetails) return res.json({ available: false, rows: [], count: 0 })
  const collection = db().collection(record.collection)
  const match = { fy, month, [metric]: { $type: 'decimal', $ne: 0 } }
  if (category) match.category = categoryMatch(category)
  if (vendor) {
    if (search && !matchesVendor(vendor, search)) return res.json({ available: true, rows: [], count: 0 })
    match.vendor = vendor
  } else if (search) {
    const vendors = new Set((await facts(record, fy)).map(row => row._id.vendor))
    match.vendor = { $in: [...vendors].filter(vendor => matchesVendor(vendor, search)) }
  }
  const [rows, count] = await Promise.all([
    collection.find(match, { projection: { _id: 0, line: 1, material: 1 } })
      .sort({ line: 1 }).skip(page * pageSize).limit(pageSize).toArray(),
    collection.countDocuments(match),
  ])
  res.json({ available: true, rows, count, columns: record.materialColumns })
})
app.get('/api/pivot', async (req, res) => {
  const options = filters.parse(req.query)
  const months = options.month ? [options.month] : periodMonths(options)
  const result = buildPivot(await facts(await dataset(), options.fy), months, options)
  res.json({ ...result, count: result.entries.length, entries: result.entries.slice(options.page * 20, (options.page + 1) * 20), months })
})
app.get('/api/export', async (req, res) => {
  const options = filters.parse(req.query)
  const months = options.month ? [options.month] : periodMonths(options)
  const { entries, total } = buildPivot(await facts(await dataset(), options.fy), months, options)
  const metrics = options.metric === 'both' ? measures : [options.metric]
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Procurement', { views: [{ state: 'frozen', xSplit: 1, ySplit: 3 }] })
  sheet.addRow([`FY ${options.fy}–${String(options.fy + 1).slice(-2)} | ${options.group} | ${options.metric}`])
  const totalLabel = options.month ? 'Month Total' : months.length === 12 ? 'FY Grand Total' : 'Period Total'
  const periods = [...months, totalLabel]
  sheet.addRow([options.group === 'vendor' ? 'Vendor' : 'Category', ...periods.flatMap(period => metrics.map((_, i) => i === 0 ? period : null))])
  sheet.addRow(['', ...periods.flatMap(() => metrics.map(metric => (metric === 'plastic' ? 'Plastic' : 'Recycled') + ' (MT)'))])
  if (metrics.length === 2) periods.forEach((_, i) => sheet.mergeCells(2, 2 + i * 2, 2, 3 + i * 2))
  const notes = []
  function row(name, entry) {
    sheet.addRow([name, ...[...entry.values, entry.total].flatMap(pair => metrics.map(metric => pair[metric] == null ? null : Number(pair[metric])))])
    const index = sheet.lastRow.number
    ;[...entry.values, entry.total].forEach((pair, period) => metrics.forEach((metric, offset) => {
      if (pair[metric] != null) return
      const state = pair.records ? 'No valid quantity' : 'No records'
      sheet.getCell(index, 2 + period * metrics.length + offset).note = state
      notes.push([name, periods[period], metric, state])
    }))
  }
  for (const entry of entries) {
    row(entry.name, entry)
    for (const child of entry.children || []) {
      row('    ' + child.name, child)
      sheet.lastRow.outlineLevel = 1
    }
  }
  row(totalLabel, total)
  sheet.getColumn(1).width = 46
  for (let index = 2; index <= 1 + periods.length * metrics.length; index++) sheet.getColumn(index).width = 17
  for (const index of [1, 2, 3, sheet.lastRow.number]) sheet.getRow(index).font = { bold: true }
  const states = workbook.addWorksheet('Data states')
  states.addRow(['Breakdown row', 'Period', 'Metric', 'Blank cell state'])
  states.addRows(notes)
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.attachment(`pidilite-procurement-FY${options.fy}.xlsx`)
  await workbook.xlsx.write(res)
  res.end()
})
app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))))
app.get(['/dashboard', '/'], (req, res) => res.sendFile(fileURLToPath(new URL('../dist/index.html', import.meta.url))))
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof z.ZodError) return res.status(400).json({ error: 'Invalid dashboard filters' })
  if (!error.status) console.error(error)
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not load procurement data' })
})
