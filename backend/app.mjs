import express from 'express'
import ExcelJS from 'exceljs'
import { z } from 'zod'
import { fileURLToPath, URL } from 'node:url'
import Decimal from 'decimal.js'
import { db, categories, displayCategory, measures, monthsFor } from './db.mjs'
import { reports } from './reports.mjs'

Decimal.set({ precision: 34 })
export const app = express()
app.disable('x-powered-by')
app.use('/api/reports', reports)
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
  const { rows: [record] } = await db().query('SELECT id, metadata FROM procurement."Procured Data metadata" WHERE active')
  if (!record) throw Object.assign(new Error('Import the workbook to initialize the dashboard.'), { status: 503 })
  return { ...record.metadata, id: record.id }
}
async function facts(record, fy) {
  if (!record.years.includes(fy)) throw Object.assign(new Error('Financial year unavailable'), { status: 404 })
  const key = record.id + ':' + fy
  if (!cache.has(key)) {
    if (cache.size >= 12) cache.delete(cache.keys().next().value)
    const request = db().query(`
      SELECT month, vendor, category, coalesce(material->>'materialGroupDescription', '') AS "materialGroup",
             sum(plastic)::text AS plastic, sum(recycled)::text AS recycled
      FROM procurement."Procured Data"
      WHERE dataset_id = $1 AND fy = $2
      GROUP BY 1, 2, 3, 4
      ORDER BY 1, 2, 3, 4
    `, [record.id, fy]).then(result => result.rows)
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
    const name = key(row)
    if (!index.has(name)) index.set(name, [])
    index.get(name).push(row)
  }
  return index
}
function sum(rows) {
  const result = empty()
  for (const row of rows) append(result, row)
  return serialize(result)
}
function series(rows, months) {
  const monthly = group(rows, id => id.month)
  return { values: months.map(month => sum(monthly.get(month) || [])), total: sum(rows) }
}
const matchesVendor = (vendor, search) => vendor.toLowerCase().includes(search.toLowerCase())
function buildPivot(rows, months, options) {
  const selected = rows.filter(id =>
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
app.get('/api/footprint', async (_req, res) => {
  const { rows } = await db().query(`
    WITH sales AS (
      SELECT trim(cells->>'A') fg, trim(cells->>'C') state,
        sum((cells->>'O')::numeric) fp, sum((cells->>'D')::numeric) qty
      FROM "Footprint Packaging"
      WHERE sheet='Sales Statewise' AND row_no>2 AND jsonb_typeof(cells->'O')='number'
      GROUP BY 1,2
    ), weights AS (
      SELECT fg,state,qty/nullif(sum(qty) OVER w,0) sales_share,
        fp/nullif(sum(fp) OVER w,0) fp_share
      FROM sales WINDOW w AS (PARTITION BY fg)
    ), bom AS MATERIALIZED (
      SELECT trim(cells->>'A') fg, trim(cells->>'N') category, trim(cells->>'T') format,
        trim(cells->>'Q') moc, trim(cells->>'U') fy, trim(cells->>'V') division,
        CASE WHEN jsonb_typeof(cells->'R')='number' THEN (cells->>'R')::numeric ELSE 0 END fp,
        CASE WHEN jsonb_typeof(cells->'K')='number' THEN (cells->>'K')::numeric ELSE 0 END qty
      FROM "Footprint Packaging" WHERE sheet='BOM' AND row_no>3 AND cells ? 'U'
        AND trim(cells->>'N') IN ('I', 'II', 'III')
    )
    SELECT category,format,moc,fy,division,state,
      sum(fp*coalesce(fp_share,sales_share,1))::float8 fp,
      sum(qty*coalesce(sales_share,fp_share,1))::float8 sales
    FROM bom LEFT JOIN weights USING(fg)
    GROUP BY 1,2,3,4,5,6
`)
  res.json(rows)
})

app.get('/api/consumption', async (req, res) => {
  const filters = z.object({
    fy: z.string().trim().max(32).default(''),
    division: z.string().trim().max(120).default(''),
    state: z.string().trim().max(120).default(''),
    search: z.string().trim().toLowerCase().max(160).default(''),
    itemDivision: z.string().max(120).optional(),
    itemCategory: z.string().max(120).default(''),
  }).parse(req.query)
  const { rows } = await db().query(`
    WITH bom_source AS MATERIALIZED (
      SELECT nullif(trim(cells->>'A'), '') fg, trim(cells->>'B') description,
        coalesce(nullif(trim(cells->>'T'), ''), 'Unspecified') format,
        coalesce(nullif(trim(cells->>'U'), ''), 'Unspecified FY') fy,
        coalesce(nullif(trim(cells->>'N'), ''), 'Unspecified') category,
        CASE WHEN trim(cells->>'N')='I' THEN coalesce(nullif(trim(cells->>'M'), ''), 'Unspecified') END subcategory,
        coalesce(nullif(trim(cells->>'Q'), ''), 'Unspecified') moc,
        coalesce(nullif(trim(cells->>'V'), ''), 'Unassigned division') division,
        CASE trim(cells->>'N')
          WHEN 'I' THEN CASE regexp_replace(cells->>'M', '[[:space:]]', '', 'g')
            WHEN 'I<0.9' THEN 1 WHEN 'I0.9-4.9' THEN 2 WHEN 'I>4.9' THEN 3 END
          WHEN 'II' THEN 4 WHEN 'III' THEN 5 END band,
        (cells->>'R')::numeric fp
      FROM "Footprint Packaging"
      WHERE sheet='BOM' AND row_no>3 AND jsonb_typeof(cells->'R')='number'
        AND trim(cells->>'N') IN ('I', 'II', 'III')
    ), report_year AS (
      SELECT coalesce(nullif($1, ''), max(fy)) fy, count(DISTINCT fy)=1 state_year_known FROM bom_source
    ), annual AS MATERIALIZED (
      SELECT b.*, ($2='' OR b.division=$2) division_matches,
        ($4='' OR strpos(lower(concat_ws(' ', b.fg, b.description, b.division, b.format, b.moc,
          'Cat ' || b.category, 'Category ' || b.category, b.subcategory)), $4)>0) search_matches
      FROM bom_source b JOIN report_year y ON b.fy=y.fy
    ), state_source AS MATERIALIZED (
      SELECT nullif(trim(cells->>'A'), '') fg,
        coalesce(nullif(trim(cells->>'C'), ''), 'Unspecified') name,
        (cells->>'O')::numeric fp,
        ARRAY(SELECT CASE WHEN jsonb_typeof(cells->part)='number' THEN (cells->>part)::numeric ELSE 0 END
          FROM unnest(ARRAY['J','K','L','M','N']) part) parts
      FROM "Footprint Packaging"
      WHERE sheet='Sales Statewise' AND row_no>2 AND jsonb_typeof(cells->'O')='number'
    ), regional AS MATERIALIZED (
      SELECT fg, name, sum(fp) fp, ARRAY[sum(parts[1]),sum(parts[2]),sum(parts[3]),sum(parts[4]),sum(parts[5])] parts,
        ($3='' OR name=$3) state_matches,
        ($4<>'' AND strpos(lower(name), $4)>0) search_matches
      FROM state_source WHERE (SELECT state_year_known FROM report_year) AND EXISTS (SELECT 1 FROM annual)
      GROUP BY fg, name
    ), geography AS (
      SELECT fg, band,
        sum(value) FILTER (WHERE state_matches)/nullif(sum(value),0) state_share,
        sum(value) FILTER (WHERE state_matches AND search_matches)/nullif(sum(value),0) search_share
      FROM regional CROSS JOIN LATERAL unnest(parts) WITH ORDINALITY AS p(value,band)
      WHERE $3<>'' OR $4<>''
      GROUP BY fg, band
    ), bom AS MATERIALIZED (
      SELECT b.fg,b.description,b.category,b.subcategory,b.format,b.moc,b.division,b.fp * weight.share fp
      FROM annual b LEFT JOIN geography g USING (fg,band)
      CROSS JOIN LATERAL (SELECT CASE WHEN b.search_matches AND $3='' THEN 1
        WHEN b.search_matches THEN coalesce(g.state_share,0)
        ELSE coalesce(g.search_share,0) END share) weight
      WHERE b.division_matches AND weight.share<>0
    ), bom_weights AS (
      SELECT fg,band, sum(fp) total, sum(fp) FILTER (WHERE division_matches) division_fp,
        sum(fp) FILTER (WHERE division_matches AND search_matches) selected_fp
      FROM annual GROUP BY fg,band
    ), allocated_states AS (
      SELECT r.name, r.fp,
        sum(p.value) original,
        array_agg(p.value * CASE WHEN r.search_matches THEN coalesce(w.division_fp/nullif(w.total,0),0)
          ELSE coalesce(w.selected_fp/nullif(w.total,0),0) END ORDER BY p.band) parts
      FROM regional r CROSS JOIN LATERAL unnest(r.parts) WITH ORDINALITY AS p(value,band)
      LEFT JOIN bom_weights w ON w.fg=r.fg AND w.band=p.band
      WHERE r.state_matches AND ($2<>'' OR ($4<>'' AND NOT r.search_matches))
      GROUP BY r.fg,r.name,r.fp,r.search_matches
    ), breakdowns AS (
      SELECT 'categories' section, category name, NULL category, sum(fp) fp FROM bom GROUP BY bom.category
      UNION ALL
      SELECT 'subcategories', subcategory, NULL, sum(fp) FROM bom WHERE category='I' GROUP BY subcategory
      UNION ALL
      SELECT 'materials', moc, category, sum(fp) FROM bom GROUP BY moc, category
      UNION ALL
      SELECT 'divisions', division, NULL, sum(fp) FROM bom GROUP BY division
    ), details AS (
      SELECT category, subcategory, format, moc, division, sum(fp)::float8 fp
      FROM bom GROUP BY category, subcategory, format, moc, division
    ), items AS (
      SELECT fg, description, category, moc, sum(fp)::float8 fp FROM bom
      WHERE division=$5 AND ($6='' OR category=$6)
      GROUP BY fg, description, category, moc
    ), state_lines AS (
      SELECT name,fp,parts FROM regional WHERE state_matches AND $2='' AND ($4='' OR search_matches)
      UNION ALL
      SELECT name,fp * selected/nullif(original,0),parts
      FROM allocated_states CROSS JOIN LATERAL (SELECT sum(val) selected FROM unnest(parts) val) x
      WHERE selected<>0
    ), states AS (
      SELECT name, sum(fp)::float8 AS fp, sum(parts[1])::float8 AS small,
        sum(parts[2])::float8 AS medium, sum(parts[3])::float8 AS large,
        sum(parts[4])::float8 AS second, sum(parts[5])::float8 AS third
      FROM state_lines GROUP BY name
    )
    SELECT
      (SELECT fy FROM report_year) fy,
      (SELECT state_year_known FROM report_year) "stateYearKnown",
      ARRAY(SELECT DISTINCT fy FROM bom_source ORDER BY fy DESC) years,
      ARRAY(SELECT DISTINCT division FROM bom_source ORDER BY division) codes,
      ARRAY(SELECT DISTINCT name FROM state_source ORDER BY name) "stateOptions",
      (SELECT coalesce(sum(fp),0)::float8 FROM bom) total,
      (SELECT coalesce(jsonb_agg(to_jsonb(b) - 'section' ORDER BY fp DESC, name), '[]'::jsonb)
        FROM breakdowns b WHERE section='categories') categories,
      (SELECT coalesce(jsonb_agg(to_jsonb(b) - 'section' ORDER BY fp DESC, name), '[]'::jsonb)
        FROM breakdowns b WHERE section='subcategories') subcategories,
      (SELECT coalesce(jsonb_agg(to_jsonb(b) - 'section' ORDER BY fp DESC, name), '[]'::jsonb)
        FROM breakdowns b WHERE section='materials') materials,
      (SELECT coalesce(jsonb_agg(to_jsonb(b) - 'section' ORDER BY fp DESC, name), '[]'::jsonb)
        FROM breakdowns b WHERE section='divisions') divisions,
      (SELECT coalesce(jsonb_agg(d ORDER BY category, subcategory, format, moc, division), '[]'::jsonb)
        FROM details d) details,
      (SELECT coalesce(jsonb_agg(i ORDER BY fp DESC, fg, description, category, moc), '[]'::jsonb) FROM items i) items,
      (SELECT coalesce(jsonb_agg(s ORDER BY fp DESC, name), '[]'::jsonb) FROM states s) states
  `, [filters.fy, filters.division, filters.state, filters.search, filters.itemDivision ?? null, filters.itemCategory])
  res.json(rows[0])
})

app.get('/api/years', async (req, res) => {
  const { rows } = await db().query(`SELECT metadata->'years' AS years FROM procurement."Procured Data metadata" WHERE active`)
  res.json(rows[0]?.years ?? [])
})

app.get('/api/packaging-calculation', async (_req, res) => {
  const { rows } = await db().query(`SELECT sheet, row_no, cells FROM "Footprint Packaging"
    WHERE sheet IN ('Calculation', 'Calculation FY 2025-26') AND row_no BETWEEN 3 AND 14 ORDER BY row_no`)
  const revised = rows.some(row => row.sheet === 'Calculation FY 2025-26')
  const cells = new Map(rows.filter(row => row.sheet === (revised ? 'Calculation FY 2025-26' : 'Calculation'))
    .map(row => [row.row_no, row.cells]))
  if (revised) {
    const headers = cells.get(11) ?? {}
    const misColumns = ['M', 'P', 'R']
    return res.json({
      year: headers.E ?? null,
      totalFeesLacs: cells.get(7)?.I ?? null,
      categories: categories.map((name, index) => ({
        name,
        rates: Object.fromEntries(['E', 'F', 'G', 'H'].filter(column => headers[column]).map(column => [
          headers[column], cells.get(12 + index)?.[column] ?? null,
        ])),
        epr: cells.get(4 + index)?.N ?? null,
        ecPerMt: cells.get(4 + index)?.F ?? null,
        feesLacs: cells.get(4 + index)?.I ?? null,
        urep: cells.get(12 + index)?.P ?? null,
      })),
      mis: {
        headers: misColumns.map(column => column === 'M' ? headers[column] + ' (%)' : headers[column]),
        rows: categories.map((name, index) => ({
          name,
          consumption: cells.get(12 + index)?.L ?? null,
          values: misColumns.map(column => cells.get(12 + index)?.[column] ?? null),
        })),
      },
    })
  }
  const headers = cells.get(11) ?? {}
  res.json({
    year: headers.K ?? null,
    totalFeesLacs: cells.get(7)?.M ?? null,
    categories: categories.map((name, index) => ({
      name,
      rates: Object.fromEntries(['K', 'L', 'M', 'N'].filter(column => headers[column]).map(column => [
        headers[column], cells.get(12 + index)?.[column] ?? null,
      ])),
      epr: cells.get(4 + index)?.T ?? null,
      ecPerMt: cells.get(4 + index)?.L ?? null,
      feesLacs: cells.get(4 + index)?.M ?? null,
      urep: null, // The imported sheet has a UReP Validation label but no results.
    })),
  })
})

app.get('/api/packaging-procured', async (req, res) => {
  const { fy, from, to, search, vendor, category } = z.object({
    ...periodFields, search: z.string().trim().toLowerCase().max(160).default(''),
    vendor: vendorFilter, category: categoryFilter,
  }).refine(value => periodMonths(value).length > 0).parse(req.query)
  const record = await dataset()
  const months = periodMonths({ fy, from, to })
  const values = [record.id, fy, months, search, vendor ?? null, category ?? null]
  const scope = `WITH grn AS (
    SELECT vendor, code, material, plastic, recycled,
      CASE category WHEN 'Category I' THEN 'Category I' WHEN 'Category II' THEN 'Category II'
        WHEN 'Category III' THEN 'Category III' ELSE 'Other / uncategorized' END category
    FROM procurement."Procured Data"
    WHERE dataset_id=$1 AND fy=$2 AND month=ANY($3) AND ($5::text IS NULL OR vendor=$5)
  ), selected AS (
    SELECT * FROM grn WHERE ($6::text IS NULL OR category=$6) AND ($4='' OR
      strpos(lower(concat_ws(' ', vendor, code, category, material->>'materialCode',
        material->>'materialDescription', material->>'plant', material->>'grNumber')), $4)>0)
  )`
  if (vendor !== undefined) {
    const { rows } = await db().query(`${scope}
      SELECT category, code, material->>'materialCode' AS "materialCode",
        material->>'materialDescription' AS description, material->>'plant' AS plant,
        sum(plastic)::float8 AS plastic, sum(recycled)::float8 AS recycled
      FROM selected GROUP BY 1,2,3,4,5
      ORDER BY sum(plastic) DESC NULLS LAST, 1,2,3,4,5`, values)
    return res.json(rows)
  }
  const { rows } = await db().query(`${scope}
    SELECT vendor, category, sum(plastic)::text AS plastic, sum(recycled)::text AS recycled
    FROM selected GROUP BY vendor, category ORDER BY category, vendor`, values)
  res.json({ total: sum(rows), categories: categories.concat('Other / uncategorized').map(name => ({
    name, total: sum(rows.filter(row => row.category === name)),
  })), vendors: rows })
})
app.get('/api/summary', async (req, res) => {
  const options = z.object({ ...periodFields, ytd: z.literal('1').optional() })
    .refine(value => periodMonths(value).length > 0).parse(req.query)
  const { fy } = options
  const record = await dataset()
  const allRows = await facts(record, fy)
  let months = periodMonths(options)
  if (options.ytd) {
    const observed = new Set(allRows.map(row => row.month))
    const lastMonth = months.findLastIndex(month => observed.has(month))
    if (lastMonth >= 0) months = months.slice(0, lastMonth + 1)
  }
  const rows = allRows.filter(row => months.includes(row.month))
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
  const quantity = metric === 'plastic' ? 'plastic' : 'recycled'
  const { rows: [result] } = await db().query(`
    WITH matches AS (
      SELECT line, material FROM procurement."Procured Data"
      WHERE dataset_id = $1 AND fy = $2 AND month = $3 AND ${quantity} <> 0
        AND ($4::text IS NULL OR vendor = $4)
        AND ($5::text IS NULL OR strpos(lower(vendor), lower($5)) > 0)
        AND ($6::text IS NULL OR CASE WHEN category = ANY($7::text[]) THEN category
             ELSE 'Other / uncategorized' END = $6)
    )
    SELECT (SELECT count(*)::int FROM matches) AS count,
      coalesce(jsonb_agg(page ORDER BY page.line), '[]'::jsonb) AS rows
    FROM (SELECT line, material FROM matches ORDER BY line LIMIT $8 OFFSET $9) page
  `, [record.id, fy, month, vendor || null, search || null, category, categories, pageSize, page * pageSize])
  res.json({ available: true, ...result, columns: record.materialColumns })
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
  if (!error.status) console.error(error.code || error.name)
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not load procurement data' })
})
