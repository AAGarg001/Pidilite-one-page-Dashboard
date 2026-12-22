import { useEffect, useRef } from 'react'
import { CalendarDays, Funnel, MapPin, RefreshCw, Search, Waypoints } from 'lucide-react'
import { Dropdown } from './components/ui/dropdown'

const periodNames = ['Full year', 'Month', 'Quarterly', 'YTD'] as const
const months = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March']
const quarters = ['Q1 · Apr–Jun', 'Q2 · Jul–Sep', 'Q3 · Oct–Dec', 'Q4 · Jan–Mar']

export const defaultConsumptionFilters = {
  fy: '', division: '', state: '', search: '', period: 'Full year' as typeof periodNames[number], part: 0,
}

export function consumptionPeriodFactor({ period, part }: typeof defaultConsumptionFilters) {
  return period === 'Quarterly' ? 1 / 4 : period === 'Month' ? 1 / 12 : period === 'YTD' ? (part + 1) / 12 : 1
}

const options = (values: string[]) => values.map(value => ({ value, label: value }))

export function ConsumptionFilters({ draft, applied, change, apply, reset, fy, years, codes, states, stateYearKnown, dashboard = false }: {
  draft: typeof defaultConsumptionFilters; applied: typeof defaultConsumptionFilters
  change: (patch: Partial<typeof defaultConsumptionFilters>) => void
  apply: () => void; reset: () => void; fy: string; years: string[]; codes: string[]; states: string[]; stateYearKnown: boolean
  dashboard?: boolean
}) {
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        search.current?.focus()
        search.current?.select()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const estimate = consumptionPeriodFactor(applied)
  const selection = applied.period === 'Quarterly' ? quarters[applied.part] : months[applied.part]
  return <form className="fp-card fp-controls" aria-label={dashboard ? 'Packaging dashboard filters' : 'Consumption filters'} onSubmit={event => { event.preventDefault(); apply() }}>
    <div className="fp-toolbar">
      <div className="fp-intro"><span><Funnel aria-hidden="true" /></span><h2>Filters</h2></div>
      <label className="fp-search"><Search aria-hidden="true" />
        <input ref={search} type="search" aria-label={dashboard ? 'Search packaging dashboard' : 'Search consumption'} placeholder={dashboard ? 'Search material, vendor, category or code' : 'Search state, code, format or MOC'}
          maxLength={160} value={draft.search} onChange={event => change({ search: event.target.value })} /><kbd>Ctrl + K</kbd>
      </label>
      <button className="fp-apply" type="submit"><Funnel aria-hidden="true" />Apply Filters</button>
      <button type="button" onClick={reset}><RefreshCw aria-hidden="true" />Reset</button>
    </div>
    <div className="fp-fields">
      <label><span><CalendarDays aria-hidden="true" />Financial Year</span>
        <Dropdown limitVisible label="Financial Year" value={draft.fy || fy} options={options(years)} onChange={fy => change({ fy })} />
      </label>
      <label><span><CalendarDays aria-hidden="true" />Period</span>
        <Dropdown limitVisible label="Period" value={draft.period}
          options={periodNames.map(value => ({ value, label: value === 'Full year' ? value : value + ' · estimate' }))}
          onChange={value => change({ period: periodNames.find(period => period === value) ?? 'Full year', part: 0 })} />
      </label>
      <label><span><Waypoints aria-hidden="true" />Business code</span>
        <Dropdown limitVisible label="Business code" value={draft.division} onChange={division => change({ division })}
          options={[{ value: '', label: 'All codes' }, ...options(codes)]} />
      </label>
      <label><span><MapPin aria-hidden="true" />State</span>
        <Dropdown limitVisible label="State" value={draft.state} onChange={state => change({ state })} disabled={!stateYearKnown}
          options={[{ value: '', label: 'All states' }, ...options(states)]} />
      </label>
      {draft.period !== 'Full year' && <label className="consumption-period-detail">
        <span><CalendarDays aria-hidden="true" />{draft.period === 'YTD' ? 'Through month' : draft.period === 'Quarterly' ? 'Quarter' : 'Month'}</span>
        <Dropdown limitVisible label={draft.period === 'Quarterly' ? 'Quarter' : 'Month'} value={String(draft.part)}
          options={(draft.period === 'Quarterly' ? quarters : months).map((label, index) => ({ label, value: String(index) }))}
          onChange={value => change({ part: Number(value) })} />
      </label>}
    </div>
    {!stateYearKnown && <p role="status">Sales Statewise has no financial-year column. State filtering requires an import with one identified financial year.</p>}
    {applied.period !== 'Full year' && <p role="status">
      {applied.period === 'YTD' ? 'YTD through ' : ''}{selection} estimate · {new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 2 }).format(estimate)} of annual footprint.
      The workbook contains annual figures.
    </p>}
    {(applied.state || applied.division || applied.search) && stateYearKnown && <p role="status">
      State filters allocate BOM footprint using the Statewise share by product and category. Business-code and BOM search results use the matching BOM share in Statewise totals.
    </p>}
  </form>
}
