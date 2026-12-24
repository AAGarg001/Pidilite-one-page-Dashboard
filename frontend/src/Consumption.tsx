import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Building2, ChartNoAxesColumnIncreasing, ChevronLeft, ChevronRight, FlaskConical, Layers, MapPin, Package, Search, X } from 'lucide-react'
import { KpiNumber } from './KpiNumber'
import { api } from './model'
import { Chart } from './Chart'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { exportMaterials } from './materialExport'
import { amount, FootprintBars, FootprintDonut, FootprintShare, tooltipCard, type FootprintAmount, type FootprintPart } from './ConsumptionCharts'
import { ConsumptionFilters, consumptionPeriodFactor, defaultConsumptionFilters } from './ConsumptionFilters'
import './composition-details.css'
import './consumption.css'

type Amount = FootprintAmount
type State = Amount & { small: number; medium: number; large: number; second: number; third: number }
type Detail = { category: string; subcategory: string | null; format: string; moc: string; division: string; fp: number }
type ConsumptionData = {
  fy: string
  stateYearKnown: boolean
  years: string[]
  codes: string[]
  stateOptions: string[]
  total: number
  categories: Amount[]
  subcategories: Amount[]
  divisions: Amount[]
  states: State[]
  details: Detail[]
}
type TableRow = { labels: string[]; values: (number | null)[] }
export type Table = { title: string; source: string; total?: number; share?: string; breakdown?: Amount[]; columns: string[]; rows: TableRow[] }
type OpenDetails = (table: Table) => void

const categoryColors: Record<string, string> = { I: '#02438f', II: '#3d99cb', III: '#e5ae00' }
const categoryLabel = (name: string) => Object.hasOwn(categoryColors, name) ? 'Cat ' + name : name
const categoryColor = (name: string) => Object.hasOwn(categoryColors, name) ? categoryColors[name] : '#8799af'
const byFootprint = (a: Amount, b: Amount) => b.fp - a.fp || a.name.localeCompare(b.name)
const sum = (rows: { fp: number }[]) => rows.reduce((total, row) => total + row.fp, 0)
const share = (value: number, total: number) => total ? (100 * value / total).toFixed(1) + '%' : '—'
const stateBands = [
  { key: 'small', label: 'I <0.9', color: '#83bbdf' },
  { key: 'medium', label: 'I 0.9 - 4.9', color: '#307db9' },
  { key: 'large', label: 'I > 4.9', color: categoryColors.I },
] as const
const catOne = (row: State) => row.small + row.medium + row.large
const displayTonnes = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const misTonnes = new Intl.NumberFormat('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

function periodData(data: ConsumptionData, factor: number): ConsumptionData {
  if (factor === 1) return data
  const scale = <T extends { fp: number }>(rows: T[]) => rows.map(row => ({ ...row, fp: row.fp * factor }))
  return { ...data, total: data.total * factor, categories: scale(data.categories), subcategories: scale(data.subcategories),
    divisions: scale(data.divisions), details: scale(data.details),
    states: scale(data.states).map(row => ({ ...row, small: row.small * factor, medium: row.medium * factor,
      large: row.large * factor, second: row.second * factor, third: row.third * factor })) }
}

function bomTable(title: string, data: Detail[], fields: Array<[keyof Omit<Detail, 'fp'>, string]>): Table {
  const grouped = new Map<string, TableRow>()
  for (const row of data) {
    const labels = fields.map(([key]) => key === 'category' ? categoryLabel(row.category) : row[key] ?? '—')
    const key = JSON.stringify(labels)
    const entry = grouped.get(key)
    if (entry) entry.values[0] = (entry.values[0] ?? 0) + row.fp
    else grouped.set(key, { labels, values: [row.fp] })
  }
  return { title, source: 'BOM', total: sum(data), columns: [...fields.map(([, label]) => label), 'Footprint (t)'],
    rows: Array.from(grouped.values()).sort((a, b) => (b.values[0] ?? 0) - (a.values[0] ?? 0)) }
}

function stateTable(data: State[], title = 'State-wise footprint'): Table {
  return { title, source: 'Sales Statewise', total: sum(data),
    columns: ['State / UT', 'Total FP (t)', 'Cat I (t)', ...stateBands.map(band => band.label + ' FP (t)'), 'Cat II (t)', 'Cat III (t)'],
    rows: data.map(row => ({ labels: [row.name], values: [row.fp, catOne(row), row.small, row.medium, row.large, row.second, row.third] })) }
}

export function DetailDialog({ table, close, status }: { table: Table; close: () => void; status?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [query, search] = useState('')
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  const filtered = table.rows.filter(row => row.labels.some(label => label.toLowerCase().includes(query.trim().toLowerCase())))
  async function downloadDetails(type: 'excel' | 'pdf') {
    setExporting(true)
    setExportError(false)
    try {
      const columns = table.columns.map((label, index) => [String(index), label] as const)
      const records = filtered.map(row => Object.fromEntries(
        [...row.labels, ...row.values].map((value, index) => [String(index), value ?? '']),
      ))
      await exportMaterials(type, table.title.replace(/[^\p{L}\p{N}-]+/gu, '-'), table.source, columns, records, table.title)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }
  const perPage = 15
  const start = page * perPage
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="pc-details consumption-dialog" aria-labelledby={titleId} onClose={close}
    onClick={event => { if (event.target === event.currentTarget) ref.current?.close() }}>
    <div className="pc-sheet">
      <header>
        <div><p>{table.source}</p><h2 id={titleId}>{table.title}</h2>{table.total !== undefined && <strong>{amount(table.total)} t total footprint</strong>}
          {table.share && <p>{table.share} of selected FY footprint</p>}</div>
        <div className="pc-actions">
          <button className="excel-download" type="button" aria-label="Download details Excel" disabled={exporting || !filtered.length} onClick={() => downloadDetails('excel')}><FileSpreadsheet /><span>Excel</span></button>
          <button className="pdf-download" type="button" aria-label="Download details PDF" disabled={exporting || !filtered.length} onClick={() => downloadDetails('pdf')}><FileText /><span>PDF</span></button>
          <button className="pc-close" aria-label={table.source === 'GRN Dump' ? 'Close procurement details' : 'Close footprint details'}
          onClick={() => ref.current?.close()}><X aria-hidden="true" /></button></div>
      </header>
      {table.breakdown && <ul className="consumption-business-breakdown" aria-label="Category footprint breakdown">
        {table.breakdown.map(row => <li key={row.name}>{row.name} <strong>{amount(row.fp)} t</strong></li>)}
      </ul>}
      {exportError && <p role="alert">Could not download the details. Please try again.</p>}
      {table.rows.length > perPage && <div className="pc-tools">
        <label><Search aria-hidden="true" /><input type="search" aria-label="Search footprint details" placeholder="Search details"
          value={query} onChange={event => { search(event.target.value); setPage(0) }} /></label>
      </div>}
      <div className="pc-scroll consumption-table" tabIndex={0} role="region" aria-label="Footprint detail table">
        <table>
          <thead><tr>{table.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>{filtered.slice(start, start + perPage).map(row => <tr key={JSON.stringify(row.labels)}>
            {row.labels.map((label, index) => <td key={index}>{label}</td>)}
            {row.values.map((value, index) => <td className="consumption-number" key={index}>{value === null ? '—' : amount(value)}</td>)}
          </tr>)}</tbody>
        </table>
        {!filtered.length && <div className="pc-empty">{status ?? 'No matching details.'}</div>}
      </div>
      <footer>
        <output aria-live="polite">{filtered.length ? start + 1 : 0}–{Math.min(start + perPage, filtered.length)} of {filtered.length} rows</output>
        {filtered.length > perPage && <nav aria-label="Footprint detail pages">
          <button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
          <button aria-label="Next page" disabled={start + perPage >= filtered.length} onClick={() => setPage(page + 1)}><ChevronRight /></button>
        </nav>}
      </footer>
    </div>
  </dialog>
}

function Section({ id, title, source, icon, children, description }: {
  id: string; title: string; source?: string; icon: ReactNode; children: ReactNode; description?: string
}) {
  return <section className="fp-card consumption-card" aria-labelledby={id}>
    <header className="fp-head"><div><h2 id={id}>{icon}{title}</h2>{description && <p>{description}</p>}</div>
      {source && <span className="consumption-source">{source}</span>}</header>
    {children}
  </section>
}

function Choices({ label, choices, value, select }: {
  label: string; choices: { value: string; label: string }[]; value: string; select: (value: string) => void
}) {
  return <div className="fp-switch" role="group" aria-label={label}>
    {choices.map(choice => <button type="button" key={choice.value} aria-pressed={value === choice.value}
      onClick={() => select(choice.value)}>{choice.label}</button>)}
  </div>
}

function Legend({ parts }: { parts: Pick<FootprintPart, 'label' | 'color'>[] }) {
  return <ul className="consumption-legend" aria-label="Chart legend">
    {parts.map(part => <li key={part.label}><i style={{ background: part.color }} />{part.label}</li>)}
  </ul>
}

function Category({ data }: { data: ConsumptionData }) {
  const categories = data.categories.map(row => ({ ...row, name: categoryLabel(row.name) }))
  return <Section id="consumption-category" title="Category Analysis" source="BOM" icon={<Layers aria-hidden="true" />}>
    <div className="consumption-category-grid">
      <div className="consumption-category-summary"><h3>Footprint share by category</h3>
        <div className="consumption-donut-layout">
          <div className="consumption-donut">
            <FootprintDonut rows={categories} title="Category footprint donut chart"
              colors={data.categories.map(row => categoryColor(row.name))} />
            <div className="consumption-donut-total"><strong>{displayTonnes.format(data.total)}</strong><small>Total footprint (t)</small></div>
          </div>
          <div className="consumption-category-links">
            {data.categories.map(row => <div key={row.name}
              style={{ '--category-color': categoryColor(row.name) } as React.CSSProperties}>
              <i /><span>{categoryLabel(row.name)}</span><strong>{displayTonnes.format(row.fp)} t</strong>
              <b>{share(row.fp, data.total)}</b>
            </div>)}
          </div>
        </div>
      </div>
      <div><h3>Cat I breakdown</h3>
        <FootprintBars rows={data.subcategories} title="Cat I band bar chart"
          parts={[{ label: 'Footprint', color: categoryColors.I, values: data.subcategories.map(row => row.fp) }]} />
      </div>
    </div>
  </Section>
}

function Materials({ data }: { data: ConsumptionData }) {
  const [category, select] = useState('')
  const [page, setPage] = useState(0)
  const [mode, setMode] = useState<'stacked' | 'grouped'>('stacked')
  const categories = Array.from(new Set(['I', 'II', 'III', ...data.categories.map(row => row.name)]))
  const [format, selectFormat] = useState('')
  const formatTotals = new Map<string, number>()
  const relevant = data.details.filter(row => !category || row.category === category)
  for (const row of relevant) formatTotals.set(row.format, (formatTotals.get(row.format) ?? 0) + row.fp)
  const rows = Array.from(formatTotals, ([name, fp]) => ({ name, fp })).sort(byFootprint)
  const activeFormat = formatTotals.has(format) ? format : ''
  const formatDetails = activeFormat ? relevant.filter(row => row.format === activeFormat) : relevant
  const grouped = new Map<string, Map<string, number>>()
  const categoryTotals = new Map<string, number>()
  for (const row of formatDetails) {
    const parts = grouped.get(row.moc) ?? new Map<string, number>()
    parts.set(row.category, (parts.get(row.category) ?? 0) + row.fp)
    grouped.set(row.moc, parts)
    categoryTotals.set(row.category, (categoryTotals.get(row.category) ?? 0) + row.fp)
  }
  const materials = Array.from(grouped, ([name, values]) => ({
    name, fp: Array.from(values.values()).reduce((total, value) => total + value, 0),
  })).sort(byFootprint)
  const parts = (category ? [category] : categories).filter(name => categoryTotals.has(name)).map(name => ({
    label: categoryLabel(name) + ' (' + share(categoryTotals.get(name) ?? 0, sum(materials)) + ')',
    color: categoryColor(name), values: materials.map(row => grouped.get(row.name)?.get(name) ?? 0),
  }))
  const total = sum(rows)
  const pageSize = 7
  const start = page * pageSize
  const last = Math.ceil(rows.length / pageSize) - 1
  const pageStart = Math.max(0, Math.min(page - 1, last - 2))
  const pages = [0, pageStart, pageStart + 1, pageStart + 2, last]
    .filter((index, position, list) => index >= 0 && index <= last && list.indexOf(index) === position)
  return <Section id="consumption-moc" title="MOC Analysis" source="BOM" icon={<FlaskConical aria-hidden="true" />}>
    <div className="consumption-controls">
      <Choices label="MOC category" value={category} select={value => { select(value); selectFormat(''); setPage(0) }}
        choices={[{ value: '', label: 'All categories' }, ...categories.map(value => ({ value, label: categoryLabel(value) }))]} />
    </div>
    <div className="consumption-mis-layout">
      <div className="consumption-mis">
        <h3><Layers aria-hidden="true" />Packaging format MIS</h3>
        <div className="consumption-mis-scroll" tabIndex={0} role="region" aria-label="MOC MIS report">
          <table aria-label="Packaging format footprint in tonnes">
            <thead><tr><th scope="col">Packaging Format</th>
              <th scope="col">Total (t)</th><th scope="col">Share</th></tr></thead>
            <tbody>{rows.slice(start, start + pageSize).map(row => <tr key={row.name} className="consumption-format-row"
              data-selected={activeFormat === row.name} onClick={() => selectFormat(row.name)}>
              <th scope="row"><button type="button" aria-pressed={activeFormat === row.name} onClick={() => selectFormat(row.name)}>
                {row.name}<ChevronRight aria-hidden="true" /></button></th>
              <td><strong>{misTonnes.format(row.fp)}</strong></td><td>{share(row.fp, total)}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={3}>No packaging formats match these filters.</td></tr>}</tbody>
            <tfoot><tr><th scope="row">Grand total</th>
              <td>{misTonnes.format(total)}</td><td>{share(total, total)}</td>
            </tr></tfoot>
          </table>
        </div>
        <div className="consumption-mis-footer">
          <output aria-live="polite">{rows.length ? start + 1 : 0}–{Math.min(start + pageSize, rows.length)} of {rows.length} formats</output>
          {rows.length > pageSize && <nav aria-label="MOC report pages">
            <button type="button" aria-label="Previous formats" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
            {pages.map((index, position) => <span key={index}>
              {position > 0 && index - pages[position - 1] > 1 && <span aria-hidden="true">…</span>}
              <button type="button" aria-label={'Page ' + (index + 1)} aria-current={page === index ? 'page' : undefined}
                onClick={() => setPage(index)}>{index + 1}</button>
            </span>)}
            <button type="button" aria-label="Next formats" disabled={start + pageSize >= rows.length} onClick={() => setPage(page + 1)}><ChevronRight /></button>
          </nav>}
        </div>
      </div>
      <div className="consumption-moc-chart">
        <div className="consumption-moc-chart-heading">
          <h3><ChartNoAxesColumnIncreasing aria-hidden="true" />{activeFormat ? `${activeFormat} MOC by Category` : 'All Formats MOC by Category'}</h3>
          {activeFormat && <button type="button" className="consumption-reset-format" onClick={() => selectFormat('')}>All formats</button>}
          <Choices label="MOC chart layout" value={mode} select={value => setMode(value === 'grouped' ? 'grouped' : 'stacked')}
            choices={[{ value: 'stacked', label: 'Stacked' }, { value: 'grouped', label: 'Grouped' }]} />
        </div>
        <Legend parts={parts} />
        <div key={activeFormat} className="consumption-moc-plot" role="region" aria-label="Packaging format MOC breakdown" tabIndex={0}>
          <FootprintBars rows={materials} title={`MOC footprint for ${activeFormat || 'all formats'} (${mode})`} parts={parts}
            materialMode={mode} eager height={Math.max(180, materials.length * (mode === 'grouped' ? 36 : 27) + 66)} />
        </div>
      </div>
    </div>
  </Section>
}

function Business({ data, open, filters }: { data: ConsumptionData; open: OpenDetails; filters: typeof defaultConsumptionFilters }) {
  const fiscalStart = (value: string) => Number(value.match(/\d{4}/)?.[0])
  const earlierYears = data.years.filter(year => fiscalStart(year) < fiscalStart(data.fy))
    .sort((a, b) => fiscalStart(a) - fiscalStart(b))
  const history = useQueries({ queries: earlierYears.map(fy => {
    const params = new URLSearchParams({ fy, division: filters.division, state: filters.state, search: filters.search.trim() }).toString()
    return { queryKey: ['consumption', params], queryFn: ({ signal }: { signal: AbortSignal }) => api<ConsumptionData>('consumption?' + params, signal) }
  }) })
  const factor = consumptionPeriodFactor(filters)
  const years = [...history.map(query => query.data ? periodData(query.data, factor) : undefined), data]
  const yearLabels = [...earlierYears, data.fy]
  const businessCodes = [...new Set(years.flatMap(year => year?.divisions.map(row => row.name) ?? []))]
  const yearColors = ['#4ba8d8', '#02438f', '#d49d08', '#5375bd', '#267d6a']
  const parts = yearLabels.map((label, index) => ({
    label, color: yearColors[(yearLabels.length - 1 - index) % yearColors.length],
    values: businessCodes.map(code => years[index]?.divisions.find(row => row.name === code)?.fp ?? null),
  }))
  const failed = history.filter(query => query.isError)
  const breakdown = (rows: Detail[]) => ['I', 'II', 'III'].map(category => ({
    name: categoryLabel(category), fp: sum(rows.filter(row => row.category === category)),
  }))
  return <Section id="consumption-business" title="Business Category Year on Year Analysis" source="BOM" icon={<Building2 aria-hidden="true" />}>
    <div className="consumption-yoy">
      <div className="fp-business-view"><h3>Trend Analysis</h3><Legend parts={parts}/></div>
      {history.some(query => query.isPending) && <p role="status">Loading prior-year footprint…</p>}
      {failed.length > 0 && <p role="alert">Some prior-year data is unavailable. <button type="button"
        onClick={() => failed.forEach(query => query.refetch())}>Retry</button></p>}
      {!earlierYears.length && <p className="consumption-trend-note">One financial year is available for this view.</p>}
      <Chart name="Business category year-over-year footprint trend" height={280} selectSeries="series"
        onSelect={(index, seriesIndex) => {
          const year = years[seriesIndex]
          const code = businessCodes[index]
          const rows = year?.details.filter(row => row.division === code)
          if (year && rows?.length) open({
            ...bomTable('Business code ' + code + ' · ' + year.fy, rows,
              [['division', 'Business code'], ['category', 'Category'], ['moc', 'MOC']]),
            share: share(sum(rows), year.total), breakdown: breakdown(rows),
          })
        }}
        option={{
          grid: { left: 55, right: 26, top: 25, bottom: 40 },
          tooltip: { trigger: 'axis', confine: true, renderMode: 'html', padding: 0, borderWidth: 0,
            formatter: (items: { dataIndex: number }[]) => {
              const index = items[0]?.dataIndex
              const code = businessCodes[index]
              if (!code) return ''
              const entries = parts.flatMap((part, yearIndex) => {
                const year = years[yearIndex]
                const value = part.values[index]
                return value == null || !year ? [] : [
                  { label: part.label, color: part.color, value: amount(value) + ' t' +
                    (years.length > 1 ? ' · ' + share(value, year.total) : '') },
                  ...breakdown(year.details.filter(row => row.division === code)).map(row => ({
                    label: row.name, color: categoryColor(row.name.slice(4)), value: amount(row.fp) + ' t',
                  })),
                ]
              })
              const value = parts[0].values[index]
              const headingDetail = years.length === 1 && value != null ? share(value, data.total) + ' share' : undefined
              return tooltipCard('Business code ' + code, entries, undefined, undefined, headingDetail)
            } },
          xAxis: { type: 'category', boundaryGap: true, data: businessCodes,
            axisLabel: { width: 70, overflow: 'truncate', rotate: businessCodes.length > 8 ? 30 : 0 } },
          yAxis: { type: 'value', axisLabel: { formatter: (value: number) => amount(value) }, splitLine: { lineStyle: { color: '#dce6f0' } } },
          series: parts.map(part => ({
            type: 'line', name: part.label, data: part.values, itemStyle: { color: part.color },
            symbol: 'circle', symbolSize: 9, showSymbol: true, lineStyle: { width: 3 },
            label: yearLabels.length === 1 && businessCodes.length <= 8 ? {
              show: true, position: 'top', color: part.color,
              formatter: ({ value }: { value: number }) => amount(value) + ' t',
            } : undefined,
          })),
        }} />
    </div>
  </Section>
}

function States({ data, open }: { data: State[]; open: OpenDetails }) {
  const [category, select] = useState('')
  const [view, setView] = useState('rank')
  const values = (key: 'I' | 'II' | 'III', row: State) => key === 'I' ? catOne(row) : key === 'II' ? row.second : row.third
  const rows = data.map(row => ({ ...row, fp: category ? values(category as 'I' | 'II' | 'III', row) : row.fp })).sort(byFootprint)
  const top = rows.slice(0, 10)
  const parts = category === 'I' ? stateBands.map(band => ({
    label: band.label, color: band.color, values: top.map(row => row[band.key]),
  })) : (['I', 'II', 'III'] as const).filter(key => !category || category === key).map(key => ({
    label: categoryLabel(key), color: categoryColor(key), values: top.map(row => values(key, row)),
  }))
  const selectState = (name: string) => open(stateTable(data.filter(row => row.name === name), name + ' footprint'))
  const stateTotals = new Map(data.map(row => [row.name, row.fp]))
  const totalFor = (name: string) => stateTotals.get(name) ?? 0
  return <Section id="consumption-state" title="State-wise Analysis" icon={<MapPin aria-hidden="true" />}>
    <div className="consumption-state-toolbar">
      <Choices label="State footprint category" value={category} select={select}
        choices={[{ value: '', label: 'Total footprint' }, ...['I', 'II', 'III'].map(value => ({ value, label: categoryLabel(value) }))]} />
      <Choices label="State chart view" value={view} select={setView}
        choices={[{ value: 'rank', label: 'Ranked bars' }, { value: 'share', label: 'Cumulative share' }]} />
      <button className="consumption-all" type="button" aria-haspopup="dialog"
        aria-label={`View breakdown for all ${data.length} states and UTs`} onClick={() => open(stateTable(data))}>
        All states <ArrowUpRight aria-hidden="true" />
      </button>
    </div>
    {view === 'rank' ? <>
      <Legend parts={parts} />
      <FootprintBars rows={top} title="State footprint stacked bar chart" parts={parts} onSelect={selectState} totalFor={totalFor} />
    </> : <FootprintShare rows={top} title="State cumulative footprint share line chart" total={sum(rows)}
      onSelect={selectState} cumulative totalFor={totalFor} />}
  </Section>
}

export function Consumption() {
  const [table, open] = useState<Table | null>(null)
  const [draft, setDraft] = useState(defaultConsumptionFilters)
  const [applied, setApplied] = useState(defaultConsumptionFilters)
  const params = new URLSearchParams({
    fy: applied.fy, division: applied.division, state: applied.state, search: applied.search.trim(),
  }).toString()
  const query = useQuery({ queryKey: ['consumption', params], placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api<ConsumptionData>('consumption?' + params, signal) })
  const source = query.data
  const data = source && Array.isArray(source.details) && Array.isArray(source.years) ? periodData(source, consumptionPeriodFactor(applied)) : undefined
  const update = (next: typeof defaultConsumptionFilters) => { open(null); setApplied(next) }
  return <main className="fp consumption">
    <div className="fp-banner"><h1>Plastic Packaging Consumption</h1>
      {data && <ConsumptionFilters draft={draft} applied={applied} change={patch => setDraft(old => ({ ...old, ...patch }))}
        apply={() => update(draft)} reset={() => { setDraft(defaultConsumptionFilters); update(defaultConsumptionFilters) }}
        fy={data.fy} years={data.years} codes={data.codes} states={data.stateOptions} stateYearKnown={data.stateYearKnown} />}
    </div>
    {query.isPending || query.isPlaceholderData ? <div className="fp-card" role="status">Loading packaging footprint…</div> : !data ?
      <div className="fp-card" role="alert">Could not load packaging consumption. <button type="button" onClick={() => query.refetch()}>Retry</button></div> :
      <>
        {!data.details.length && !data.states.length && <p className="fp-card" role="status">No footprint matches the applied filters.</p>}
        <div className="consumption-metrics consumption-summary">
          {[
            { label: 'Packaging Consumption', value: data.total, unit: 't', icon: Package },
            { label: 'States and UTs', value: data.states.length, unit: '', icon: MapPin },
          ].map(({ label, value, unit, icon: Icon }, index) =>
            <article className={'fp-metric' + (index === 0 ? ' total' : '')} key={label}>
              <b><Icon aria-hidden="true" />{label}</b>
              <strong><KpiNumber value={value} places={unit ? 2 : 0} /> <span className="fp-unit">{unit}</span></strong>
            </article>)}
        </div>
        <Category data={data} />
        <Materials data={data} />
        <Business data={data} open={open} filters={applied} />
        <States data={data.states} open={open} />
      </>}
    {table && <DetailDialog table={table} close={() => open(null)} />}
  </main>
}
