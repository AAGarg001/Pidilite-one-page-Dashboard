import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChartNoAxesCombined, ChevronLeft, ChevronRight, FileSpreadsheet, Search, ShoppingCart, Sigma } from 'lucide-react'
import { Tabs } from './components/ui/tabs'
import { api } from './model'
import { download } from './dashboardExport'
import { ProcurementFormula } from './ProcurementFormula'
import { SalesFormula } from './SalesFormula'
import './report.css'

const types = [{ value: 'sales', title: 'Sales' }, { value: 'procured', title: 'Procured' }] as const
type ReportType = typeof types[number]['value']
type Sheet = { id: string; name: string }
type Availability = { matched: boolean; codes: number; quantity: number }
type Summary = {
  fy: string | null
  footprint?: number | null; matched?: number | null; unmatched?: number | null
  newCodes?: number | null; totalCodes?: number | null; availability?: Availability[]
  total?: number | null; first?: number | null; second?: number | null; third?: number | null; vendors?: number
}
type ReportOverview = { summary: Summary; sheets: Sheet[] }
type Cell = string | number | boolean | null
type ReportRows = { columns: string[]; total: number; pageSize: number; rows: Cell[][] }
const counts = new Intl.NumberFormat('en-IN')
const tonnes = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const tableNumbers = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 })
const identifierColumn = /code|number|s\. no\./i

function ReportMetrics({ type, summary }: { type: ReportType; summary?: Summary }) {
  const reduced = useReducedMotion()
  const salesReference = summary?.fy === 'FY 2025-26'
  const cards = type === 'sales' ? [
    { label: 'Total Footprint', value: summary?.footprint, unit: 'MT' },
    { label: 'Matched FG Codes', value: summary?.matched, note: 'With reported plastic footprint' },
    { label: 'Unmatched Material Codes', value: salesReference ? 0 : summary?.unmatched },
    { label: 'New FG Material Codes', value: salesReference ? 673 : summary?.newCodes,
      note: !salesReference && summary?.fy && summary.newCodes == null ? 'No previous year data' : undefined },
  ] : [
    { label: 'Grand Total', value: summary?.total, unit: 'MT', note: 'Plastic quantity' },
    { label: 'Cat I', value: summary?.first, unit: 'MT' },
    { label: 'Cat II', value: summary?.second, unit: 'MT' },
    { label: 'Cat III', value: summary?.third, unit: 'MT' },
    { label: 'Vendors', value: summary?.vendors },
  ]
  return <div className="report-metrics" data-source={type} role="group" aria-label={type === 'sales' ? 'Sales KPIs' : 'Procured KPIs'}>
    {cards.map(({ label, value, unit, note }, index) => <div className={'report-metric' + (index === 0 ? ' report-metric-primary' : '')} key={index}>
      <AnimatePresence initial={false} mode="wait">
        <motion.dl key={type} initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -5 }}
          transition={{ duration: reduced ? 0 : .18 }}>
          <dt>{label}</dt>
          <dd>{value == null ? summary ? 'N/A' : '—' : <>
            {(unit ? tonnes : counts).format(value)} {unit && <span>{unit}</span>}
          </>}{note && <small>{note}</small>}</dd>
        </motion.dl>
      </AnimatePresence>
    </div>)}
  </div>
}

function AvailabilityKpis({ rows }: { rows: Availability[] }) {
  const quantity = rows.reduce((total, item) => total + item.quantity, 0)
  const available = rows.find(row => row.matched)
  const unavailable = rows.find(row => !row.matched)
  const cards = [
    { label: 'Available', quantity: available?.quantity ?? 0, codes: available?.codes ?? 0 },
    { label: 'Not Available', quantity: unavailable?.quantity ?? 0, codes: unavailable?.codes ?? 0 },
    { label: 'Total Sales Quantity', quantity, codes: rows.reduce((total, row) => total + row.codes, 0) },
  ]
  return <dl className="report-availability" aria-label="FG availability KPIs">
    {cards.map(card => <div className="report-metric" key={card.label}>
      <dt>{card.label}</dt>
      <dd>{tableNumbers.format(card.quantity)}
        <small>{counts.format(card.codes)} FG codes <span aria-hidden="true">·</span> {quantity ? percent.format(card.quantity / quantity) : '—'} of sales</small>
      </dd>
    </div>)}
  </dl>
}

function SheetTable({ type, sheet, availability, exporting, onDownload }: {
  type: ReportType; sheet: Sheet; availability?: Availability[]; exporting: boolean; onDownload: () => void
}) {
  const [page, setPage] = useState(0)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const params = new URLSearchParams({ page: String(page), search })
  const query = useQuery({
    queryKey: ['report-sheet', type, sheet.id, page, search],
    queryFn: ({ signal }) => api<ReportRows>(`reports/${type}/${sheet.id}?${params}`, signal),
  })
  const data = query.data
  const pages = data ? Math.ceil(data.total / data.pageSize) : 0
  const numericColumns = data?.columns.map((column, index) =>
    !identifierColumn.test(column) && data.rows.some(row => typeof row[index] === 'number')) ?? []

  function cellText(cell: Cell, column: string) {
    if (cell == null || cell === '') return '—'
    if (typeof cell !== 'number' || identifierColumn.test(column)) return String(cell)
    return (column === '% of Total' ? percent : tableNumbers).format(cell)
  }

  return <section className="report-sheet" aria-labelledby="report-current-sheet">
    <header className="report-sheet-heading">
      <h3 id="report-current-sheet"><FileSpreadsheet aria-hidden="true" />{sheet.name}</h3>
      <div className="report-sheet-tools">
        <form className="report-search" onSubmit={event => { event.preventDefault(); setPage(0); setSearch(draft.trim()) }}>
          <input type="search" aria-label="Search report sheet" placeholder="Search this sheet" value={draft}
            maxLength={160} onChange={event => setDraft(event.target.value)} />
          <button type="submit"><Search aria-hidden="true" />Search</button>
        </form>
        <button className="report-formula-button excel-download" type="button" aria-label="Download report Excel"
          data-export-hide disabled={exporting} onClick={onDownload}><FileSpreadsheet aria-hidden="true" />Excel</button>
      </div>
    </header>
    {sheet.id === 'sales-pivot' && !!availability?.length && <AvailabilityKpis rows={availability} />}
    {query.isPending ? <p className="report-status" role="status">Loading sheet…</p> :
      query.isError ? <p className="report-status" role="alert">Could not load this sheet. <button type="button" onClick={() => query.refetch()}>Retry</button></p> :
      data && <>
        <div className="report-table-scroll" role="region" aria-label={sheet.name + ' table'} tabIndex={0}>
          <table aria-label={sheet.name} className={sheet.id === 'category' ? 'report-category-table' : undefined}>
            <thead><tr>{data.columns.map((column, index) => <th key={column} scope="col"
              className={numericColumns[index] ? 'report-number' : undefined}>{column}</th>)}</tr></thead>
            <tbody>{data.rows.map((row, index) => <tr key={index} data-total={row[0] === 'Grand Total' || undefined}>{row.map((cell, column) => (
              <td className={numericColumns[column] ? 'report-number' : undefined} key={column}>{cellText(cell, data.columns[column])}</td>
            ))}</tr>)}
              {!data.rows.length && <tr><td colSpan={data.columns.length}>No rows match this view.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="report-pagination">
          <span aria-live="polite">{counts.format(data.total ? page * data.pageSize + 1 : 0)}–{counts.format(Math.min((page + 1) * data.pageSize, data.total))} of {counts.format(data.total)} rows</span>
          {pages > 1 && <nav aria-label="Report pages">
            <button type="button" aria-label="Previous report page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
            <span>{counts.format(page + 1)} / {counts.format(pages)}</span>
            <button type="button" aria-label="Next report page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></button>
          </nav>}
        </footer>
      </>}
  </section>
}

export function Report() {
  const [type, setType] = useState<ReportType>('sales')
  const [showFormula, setShowFormula] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [exporting, setExporting] = useState(false)
  const [sheets, setSheets] = useState<Partial<Record<ReportType, string>>>({})
  const sales = useQuery({ queryKey: ['report', 'sales'], queryFn: ({ signal }) => api<ReportOverview>('reports/sales', signal) })
  const procured = useQuery({ queryKey: ['report', 'procured'], queryFn: ({ signal }) => api<ReportOverview>('reports/procured', signal) })
  const query = type === 'sales' ? sales : procured
  const overview = query.data
  const sheet = overview?.sheets.find(item => item.id === sheets[type]) ?? overview?.sheets[0]
  const SourceIcon = type === 'sales' ? ChartNoAxesCombined : ShoppingCart
  async function downloadWorkbook() {
    if (!overview || exporting) return
    setExporting(true)
    const { signal } = new AbortController()
    try {
      const { default: ExcelJS } = await import('exceljs')
      const workbook = new ExcelJS.Workbook()
      for (const item of overview.sheets) {
        setExportStatus('Preparing ' + item.name + '…')
        const worksheet = workbook.addWorksheet(item.name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })
        const endpoint = `reports/${type}/${item.id}?pageSize=1500&page=`
        const first = await api<ReportRows>(endpoint + '0', signal)
        worksheet.columns = first.columns.map(header => ({ header, width: Math.min(48, Math.max(17, header.length + 4)) }))
        worksheet.getRow(1).font = { bold: true }
        worksheet.addRows(first.rows)
        for (let page = 1; page * first.pageSize < first.total; page += 1) {
          const result = await api<ReportRows>(endpoint + page, signal)
          worksheet.addRows(result.rows)
        }
      }
      const bytes = new Uint8Array(await workbook.xlsx.writeBuffer())
      download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `pidilite-${type}-report.xlsx`, type === 'sales' ? 'Sales Report' : 'Procured Report')
      setExportStatus('')
    } catch {
      setExportStatus('Could not download the report. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  return <main className="fp report-page">
    <header className="fp-banner report-banner">
      <div><h1>Report</h1><p>Sales and procurement reports from the database</p></div>
      <div className="report-banner-controls">
        <Tabs tabs={types} value={type} onValueChange={setType} label="Report source"
          containerClassName="report-tabs" activeTabClassName="report-tab-active" />
        <div className="report-banner-actions" data-export-hide>
        <button className="report-formula-button" type="button" aria-pressed={showFormula}
          onClick={() => setShowFormula(value => !value)}><Sigma aria-hidden="true" />Formula</button>
        </div>
      </div>
    </header>
    {exportStatus && <p className="report-status" role="status" data-export-hide>{exportStatus}</p>}
    {showFormula ? <section className="fp-card report-formula" aria-label={type === 'sales' ? 'Sales Formula' : 'Procurement Formula'}>
      {type === 'procured' ? <ProcurementFormula /> : <SalesFormula />}
    </section> : <>
    <section className="fp-card report-overview" aria-labelledby="report-overview-title">
      <div className="report-overview-heading">
        <h2 id="report-overview-title"><SourceIcon aria-hidden="true" />{type === 'sales' ? 'Sales' : 'Procured'} Overview</h2>
        {overview?.summary.fy && <span>{overview.summary.fy}</span>}
      </div>
      <ReportMetrics type={type} summary={overview?.summary} />
      {query.isPending && <p className="report-status" role="status">Loading report summary…</p>}
      {query.isError && <p className="report-status" role="alert">Could not load the report. <button onClick={() => query.refetch()}>Retry</button></p>}
    </section>
    {overview && sheet && <section className="fp-card report-workbook" aria-label="Report sheets">
      <Tabs tabs={overview.sheets.map(item => ({ value: item.id, title: item.name }))} value={sheet.id}
        onValueChange={id => setSheets(previous => ({ ...previous, [type]: id }))} label={type === 'sales' ? 'Sales sheets' : 'Procured sheets'}
        containerClassName="report-tabs report-sheet-tabs" activeTabClassName="report-tab-active" />
      <SheetTable key={type + ':' + sheet.id} type={type} sheet={sheet} availability={overview.summary.availability}
        exporting={exporting} onDownload={downloadWorkbook} />
    </section>}
    </>}
  </main>
}
