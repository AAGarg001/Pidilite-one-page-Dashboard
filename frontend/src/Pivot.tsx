import { Dropdown } from './components/ui/dropdown'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ListTree, Search, X } from 'lucide-react'
import { Switch, views } from './components/ui/switch'
import { MonthlyChart } from './RechartsViews'
import { Button } from './components/ui/button'
import { api, colors, label, monthLabel, selectedMetrics, state, type Metric, type Pair, type Row, type Series, type View } from './model'

type PivotResponse = { entries: Row[]; total: Series; count: number; months: string[] }
const groups = [{ value: 'vendor', label: 'Vendor' }, { value: 'category', label: 'Category' }] as const
const pageSize = 20
const categories = ['Category I', 'Category II', 'Category III', 'Other / uncategorized']
function Totals({ pair, measures }: { pair: Pair; measures: Metric[] }) {
  return <span className="breakdown-totals">{measures.map(metric => <span key={metric} style={{ color: colors[metric] }}>
    <small>{label[metric]}</small><strong>{state(pair, metric)}</strong>
  </span>)}</span>
}
function MonthCards({ values, months, measures }: { values: Pair[]; months: string[]; measures: Metric[] }) {
  const maxima = Object.fromEntries(measures.map(metric => [metric, Math.max(0, ...values.map(pair => Math.abs(Number(pair[metric]))))]))
  return <ol className="month-cards" aria-label="Monthly quantities">
    {months.map((month, index) => <li key={month}>
      <strong>{monthLabel(month, false)}</strong>
      {measures.map(metric => {
        const value = values[index][metric]
        const width = value == null || !maxima[metric] ? 0 : Math.abs(Number(value)) / maxima[metric] * 100
        return <div className="month-measure" key={metric}>
          <span className={"month-value " + metric}><small>{label[metric]}</small><strong>{state(values[index], metric)}</strong></span>
          <div className="month-track" aria-hidden="true"><i style={{ width: width + '%', background: colors[metric] }} /></div>
        </div>
      })}
    </li>)}
  </ol>
}
function Explorer({ entries, months, measures }: { entries: Row[]; months: string[]; measures: Metric[] }) {
  const [selected, setSelected] = useState('')
  const [supplier, setSupplier] = useState('')
  const row = entries.find(item => item.name === selected) || entries[0]
  const active = row.children?.find(item => item.name === supplier) || row
  return <div className="explorer">
    <div className="explorer-picker" aria-label="Choose a breakdown item">
      {entries.map(item => <button type="button" key={item.name} aria-pressed={row.name === item.name} onClick={() => { setSelected(item.name); setSupplier('') }}>
        <span>{item.name}</span><ChevronRight />
      </button>)}
    </div>
    <div className="explorer-detail">
      <div className="explorer-heading"><h3>{active.name}</h3><Totals pair={active.total} measures={measures} /></div>
      {!!row.children?.length && <div className="explorer-supplier">Contributing supplier <Dropdown label="Contributing supplier" value={active === row ? '' : active.name} onChange={setSupplier}
        options={[{ value: '', label: 'All contributing suppliers' }, ...row.children.map(child => ({ value: child.name, label: child.name }))]} /></div>}
      {measures.length === 2
        ? <div className="split">{measures.map(metric => <div key={metric}><h3>{label[metric]} (MT)</h3><MonthlyChart months={months} values={active.values} measures={[metric]} height={170} name={label[metric] + ' monthly quantities'} /></div>)}</div>
        : <MonthlyChart months={months} values={active.values} measures={measures} height={205} name="Monthly quantities by selected item" />}
      <details className="chart-values"><summary>View exact monthly quantities</summary><MonthCards values={active.values} months={months} measures={measures} /></details>
    </div>
  </div>
}
export function Pivot({ fy, months }: { fy: number; months: string[] }) {
  const [group, setGroup] = useState<'vendor' | 'category'>('vendor')
  const [metric, setMetric] = useState<View>('recycled')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [month, setMonth] = useState('')
  const [sort, setSort] = useState('desc')
  const [page, setPage] = useState(0)
  const params = new URLSearchParams({ fy: String(fy), group, metric, sort, page: String(page) })
  if (search.trim()) params.set('search', search.trim())
  if (category) params.set('category', category)
  if (month) params.set('month', month)
  const query = useQuery({ queryKey: ['pivot', params.toString()], queryFn: ({ signal }) => api<PivotResponse>('pivot?' + params, signal) })
  const measures = selectedMetrics(metric)
  const clear = () => { setSearch(''); setCategory(''); setMonth(''); setPage(0) }
  const totalLabel = month ? monthLabel(month, false) + ' Total' : 'FY Grand Total'
  const exportFilters = [
    groups.find(option => option.value === group)?.label,
    views.find(option => option.value === metric)?.label,
    category || 'All categories',
    month ? monthLabel(month, false) : 'All months',
    search.trim() && 'Vendor search: ' + search.trim(),
  ].filter(Boolean).join(' · ')
  return <section className="panel pivot" aria-labelledby="breakdown-heading">
    <div className="panel-header"><div><h2 id="breakdown-heading"><ListTree />Monthly Procurement Breakdown</h2><p>Explore supplier and category totals for the selected FY</p></div></div>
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
      {!!query.data?.entries.length && <Explorer key={params.toString()} entries={query.data.entries} months={query.data.months} measures={measures} />}
      {query.isPending && <p className="pivot-note" role="status">Loading breakdown...</p>}
      {query.isError && <div className="pivot-note" role="alert">{query.error.message} <Button onClick={() => query.refetch()}>Retry</Button></div>}
      {query.data?.count === 0 && <p className="pivot-note">No rows match the current filters.</p>}
    </div>
    <div className="pivot-footer"><span>Values in MT · Grand total includes all matching rows</span>
      <div><span>{query.data?.count ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, query.data.count)} of ${query.data.count}` : '0 rows'}</span>
        <Button aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
        <Button aria-label="Next page" disabled={!query.data || (page + 1) * pageSize >= query.data.count} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div></div>
  </section>
}
