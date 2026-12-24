import { SectionSkeleton } from './FootprintSkeleton'
import { Dropdown } from './components/ui/dropdown'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, ListTree, Search, X } from 'lucide-react'
import { Switch, views } from './components/ui/switch'
import { MonthlyChart } from './RechartsViews'
import { Button } from './components/ui/button'
import { exportMaterials } from './materialExport'
import { api, colors, format, label, monthLabel, selectedMetrics, state, type Metric, type Pair, type Row, type Series, type View } from './model'

type PivotResponse = { entries: Row[]; total: Series; count: number; months: string[] }
const groups = [{ value: 'vendor', label: 'Vendor' }, { value: 'category', label: 'Category' }] as const
const pageSize = 20
const columns = [
  ['materialCode', 'Material Code'],
  ['materialDescription', 'Material Description'],
  ['plant', 'Plant'],
  ['grNumber', 'GR Number'],
  ['materialGroup', 'Material Group'],
  ['materialGroupDescription', 'Material Group Description'],
  ['pmCategory', 'PM CATEGORY'],
] as const

type Selection = { month: string; metric: Metric; pair: Pair; filters: Record<string, string>; name?: string }
type MaterialResponse = {
  available: boolean
  count: number
  columns?: [string, string][]
  rows: { line: number; material: Record<string, string> }[]
}
const materialPageSize = 25

function MaterialRows({ fy, selection, onClose }: { fy: number; selection: Selection; onClose: () => void }) {
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const exportRequest = useRef<AbortController | null>(null)
  useEffect(() => () => exportRequest.current?.abort(), [])
  const { month, metric } = selection
  const filters = { fy: String(fy), month, metric, ...selection.filters }
  const query = useQuery({
    queryKey: ['materials', fy, month, metric, page, selection.filters],
    queryFn: ({ signal }) => api<MaterialResponse>('materials?' + new URLSearchParams({
      ...filters, page: String(page),
    }), signal),
  })
  const data = query.data
  const visibleColumns = data?.columns ?? columns
  const subtitle = [label[metric], monthLabel(month), state(selection.pair, metric), selection.name].filter(Boolean).join(' · ')

  async function runExport(type: 'excel' | 'pdf') {
    if (exportRequest.current || !data?.count) return
    const controller = new AbortController()
    exportRequest.current = controller
    setExporting(true)
    setExportError('')
    try {
      const requestedPageSize = 500
      const fetchPage = (page: number) => api<MaterialResponse>('materials?' + new URLSearchParams({
        ...filters, page: String(page), pageSize: String(requestedPageSize),
      }), controller.signal)
      const first = await fetchPage(0)
      if (!first.rows.length) throw new Error('No matching material records are available to download.')
      // Older API servers ignore pageSize and return 25 rows per page.
      const batchSize = first.rows.length
      const pageCount = Math.ceil(first.count / batchSize)
      const rows = [...first.rows]
      const concurrency = 6
      for (let start = 1; start < pageCount; start += concurrency) {
        const pages = await Promise.all(Array.from({ length: Math.min(concurrency, pageCount - start) },
          (_, index) => fetchPage(start + index)))
        for (const next of pages) {
          if (next.count !== first.count) throw new Error('Material records changed. Please retry the download.')
          rows.push(...next.rows)
        }
      }
      if (rows.length !== first.count) throw new Error('Could not load all material records. Please retry.')
      await exportMaterials(type, `pidilite-material-details-${month}-${metric}`, subtitle, first.columns ?? columns,
        rows.map(row => row.material), 'Material Details', 'Material Details · ' + monthLabel(month))
    } catch (error) {
      if (!controller.signal.aborted) setExportError(error instanceof Error ? error.message : 'Material download failed.')
    } finally {
      exportRequest.current = null
      if (!controller.signal.aborted) setExporting(false)
      controller.abort()
    }
  }

  return <>
    <div className="panel-header">
      <div><h2 id="material-heading">Material Details</h2><p>{subtitle}</p></div>
      <div className="material-actions">
        <Button className="excel-download" aria-label="Download material details Excel" disabled={exporting || !data?.count} onClick={() => runExport('excel')}><FileSpreadsheet /> Excel</Button>
        <Button className="pdf-download" aria-label="Download material details PDF" disabled={exporting || !data?.count} onClick={() => runExport('pdf')}><FileText /> PDF</Button>
        <Button aria-label="Close material details" autoFocus onClick={onClose}><X /></Button>
      </div>
    </div>
    {exporting && <p className="material-status" role="status">Preparing material download…</p>}
    {exportError && <p className="material-status" role="alert">{exportError}</p>}
    {query.isPending && <SectionSkeleton label="Loading material details" />}
    {query.isError && <p className="material-status" role="alert">{query.error.message} <Button onClick={() => query.refetch()}>Retry</Button></p>}
    {data && !data.available && <p className="material-status">Material details will be available after the source workbook is re-imported.</p>}
    {data?.available && data.count === 0 && <p className="material-status">No matching material records.</p>}
    {data && data.count > 0 && <div className="material-table-wrap" tabIndex={0} role="region" aria-label="Material records">
      <table>
        <thead><tr>{visibleColumns.map(([key, heading]) => <th key={key} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{data.rows.map(row => <tr key={row.line}>{visibleColumns.map(([key]) => <td key={key}>{row.material[key] || '—'}</td>)}</tr>)}</tbody>
      </table>
    </div>}
    {(page > 0 || (data?.count ?? 0) > 0) && <div className="material-footer">
      <span role="status">{data && `${format(page * materialPageSize + 1)}–${format(page * materialPageSize + data.rows.length)} of ${format(data.count)} records`}</span>
      <Button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(current => current - 1)}><ChevronLeft /></Button>
      <Button aria-label="Next page" disabled={!data || (page + 1) * materialPageSize >= data.count} onClick={() => setPage(current => current + 1)}><ChevronRight /></Button>
    </div>}
  </>
}


const categories = ['Category I', 'Category II', 'Category III', 'Other / uncategorized']
function Totals({ pair, measures }: { pair: Pair; measures: Metric[] }) {
  return <span className="breakdown-totals">{measures.map(metric => <span key={metric} style={{ color: colors[metric] }}>
    <small>{label[metric]}</small><strong>{state(pair, metric)}</strong>
  </span>)}</span>
}
export function Pivot({ fy, months }: { fy: number; months: string[] }) {
  const [group, setGroup] = useState<'vendor' | 'category'>('vendor')
  const [metric, setMetric] = useState<View>('both')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [month, setMonth] = useState('')
  const [sort, setSort] = useState('desc')
  const [page, setPage] = useState(0)
  const [item, setItem] = useState<{ name: string; group: typeof group } | null>(null)
  const [supplier, setSupplier] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const params = new URLSearchParams({ fy: String(fy), group, metric, sort, page: String(page) })
  if (months.length < 12) {
    params.set('from', months[0])
    params.set('to', months[months.length - 1])
  }
  if (search.trim()) params.set('search', search.trim())
  if (category) params.set('category', category)
  if (month) params.set('month', month)
  const query = useQuery({ queryKey: ['pivot', params.toString()], queryFn: ({ signal }) => api<PivotResponse>('pivot?' + params, signal) })
  const breakdown = query.data
  const row = item?.group === group ? breakdown?.entries.find(entry => entry.name === item.name) : undefined
  const contributingVendor = row?.children?.find(child => child.name === supplier)
  const active = contributingVendor || row
  const chart = active || breakdown?.total
  const measures = selectedMetrics(metric)
  function selectBar(month: string, metric: Metric) {
    if (!breakdown || !chart) return
    const pair = chart.values[breakdown.months.indexOf(month)]
    const vendor = group === 'vendor' ? row?.name : contributingVendor?.name
    const materialCategory = group === 'category' && row ? row.name : category
    const filters = {
      ...(search.trim() && { search: search.trim() }),
      ...(materialCategory && { category: materialCategory }),
      ...(vendor && { vendor }),
    }
    setSelection({ month, metric, pair, filters, name: active?.name })
    dialog.current?.showModal()
  }
  const clear = () => { setSearch(''); setCategory(''); setMonth(''); setPage(0) }
  const totalLabel = month ? monthLabel(month, false) + ' Total' : months.length === 12 ? 'FY Grand Total' : 'Period Total'
  const exportFilters = [
    groups.find(option => option.value === group)?.label,
    views.find(option => option.value === metric)?.label,
    category || 'All categories',
    month ? monthLabel(month, false) : 'All months',
    search.trim() && 'Vendor search: ' + search.trim(),
    active?.name,
  ].filter(Boolean).join(' · ')
  return <section className="panel pivot" aria-labelledby="breakdown-heading">
    <div className="panel-header"><div><h2 id="breakdown-heading"><ListTree />Monthly Procurement Breakdown</h2><p>Choose a vendor or category, then select a bar to view material details.</p></div></div>
    <div className="pivot-tools" data-export-filters={exportFilters}>
      <div><span>Group by</span><Switch name="Group by" options={[...groups]} value={group} onChange={value => { setGroup(value); setPage(0) }} /></div>
      <div><span>Quantity</span><Switch name="Pivot quantity" options={[...views]} value={metric} onChange={value => { setMetric(value); setPage(0) }} /></div>
      <label><span>Vendor search</span><span className="search-wrap"><Search /><input value={search} placeholder="Search vendors" maxLength={300} onChange={event => { setSearch(event.target.value); setPage(0) }} /></span></label>
      <div><span>Category filter</span><Dropdown label="Category filter" value={category} onChange={value => { setCategory(value); setPage(0) }}
        options={[{ value: '', label: 'All categories' }, ...categories.map(item => ({ value: item, label: item }))]} /></div>
      <div><span>Sort rows</span><Dropdown label="Sort rows" value={sort} onChange={value => { setSort(value); setPage(0) }}
        options={[{ value: 'name', label: 'Name A-Z' }, { value: 'desc', label: 'Highest total' }, { value: 'asc', label: 'Lowest total' }]} /></div>
      <div><span>Month filter</span><Dropdown label="Month filter" value={month} onChange={value => { setMonth(value); setPage(0) }}
        options={[{ value: '', label: 'All months' }, ...months.map(item => ({ value: item, label: monthLabel(item, false) }))]} /></div>
    </div>
    {(category || search || month) && <div className="chips">
      {category && <Button onClick={() => { setCategory(''); setPage(0) }}>{category}<X /></Button>}
      {search && <Button onClick={() => { setSearch(''); setPage(0) }}>Search: {search}<X /></Button>}
      {month && <Button onClick={() => { setMonth(''); setPage(0) }}>{monthLabel(month, false)}<X /></Button>}
      <Button onClick={clear}>Clear filters</Button>
    </div>}
    {metric === 'both' && sort !== 'name' && <p className="pivot-note">Sorted by Plastic {month ? 'month total' : 'FY total'}.</p>}
    <div className="breakdown-results">
      {query.data && <div className="breakdown-total"><div><strong>{totalLabel}</strong><span>All matching results</span></div><Totals pair={query.data.total.total} measures={measures} /></div>}
      {breakdown && chart && !!breakdown.entries.length && <div className="explorer">
        <div className="explorer-picker" role="group" aria-label={group === 'vendor' ? 'Vendors' : 'Categories'}>
          <button type="button" aria-pressed={!row} onClick={() => { setItem(null); setSupplier('') }}>
            <span>{group === 'vendor' ? 'All vendors' : 'All categories'}</span><ChevronRight />
          </button>
          {breakdown.entries.map(entry => <button type="button" key={entry.name} aria-pressed={row === entry}
            onClick={() => { setItem({ name: entry.name, group }); setSupplier('') }}>
            <span>{entry.name}</span><ChevronRight />
          </button>)}
        </div>
        <div className="explorer-detail">
          {active && <div className="explorer-heading"><h3>{active.name}</h3><Totals pair={active.total} measures={measures} /></div>}
          {!!row?.children?.length && <div className="explorer-supplier">Contributing supplier <Dropdown label="Contributing supplier"
            value={contributingVendor?.name || ''} onChange={setSupplier}
            options={[{ value: '', label: 'All contributing suppliers' }, ...row.children.map(child => ({ value: child.name, label: child.name }))]} /></div>}
          <div className="procurement-chart-scroll" role="region" aria-label="Monthly chart" tabIndex={0}>
            <div className="legend">{measures.map(metric => <span key={metric}><i style={{ background: colors[metric] }} />{label[metric]}</span>)}</div>
            <MonthlyChart months={breakdown.months} values={chart.values} measures={measures} height={320}
              name="Monthly plastic and recycled procurement in metric tonnes" onBarSelect={selectBar} />
          </div>
        </div>
      </div>}
      {query.isPending && <SectionSkeleton label="Loading breakdown" />}
      {query.isError && <div className="pivot-note" role="alert">{query.error.message} <Button onClick={() => query.refetch()}>Retry</Button></div>}
      {query.data?.count === 0 && <p className="pivot-note">No rows match the current filters.</p>}
    </div>
    <div className="pivot-footer"><span>Values in MT · Grand total includes all matching rows</span>
      <div><span>{query.data?.count ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, query.data.count)} of ${query.data.count}` : '0 rows'}</span>
        <Button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
        <Button aria-label="Next page" disabled={!query.data || (page + 1) * pageSize >= query.data.count} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div></div>
    <dialog ref={dialog} className="material-dialog" aria-labelledby="material-heading" data-export-hide
      onClose={() => setSelection(null)} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      <div className="material-content">
        {selection && <MaterialRows fy={fy} selection={selection} onClose={() => dialog.current?.close()} />}
      </div>
    </dialog>
  </section>
}
