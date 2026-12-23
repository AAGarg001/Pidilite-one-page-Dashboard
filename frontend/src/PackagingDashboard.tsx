import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Building2, Layers, Package, ShoppingCart } from 'lucide-react'
import { DetailDialog, type Table } from './Consumption'
import { ConsumptionFilters, consumptionPeriodFactor, defaultConsumptionFilters } from './ConsumptionFilters'
import { PackagingRanking } from './PackagingRanking'
import { Tabs } from './components/ui/tabs'
import { KpiNumber } from './KpiNumber'
import type { CalculationFees } from './EprFees'
import { api, label, selectedMetrics, type Metric, type Pair, type QuantityRow, type View } from './model'
import './packaging-dashboard.css'

type Footprint = { name: string; fp: number }
type ConsumptionData = {
  fy: string | null; years: string[]; codes: string[]; stateOptions: string[]; stateYearKnown: boolean
  total: number; categories: Footprint[]; details: { division: string; category: string; fp: number }[]
  items: { fg: string | null; description: string | null; category: string; moc: string; fp: number }[]
}
type Measure = Record<Metric, number | null>
type ProcurementData = { total: Pair; categories: QuantityRow[]; vendors: (Pick<Pair, Metric> & { vendor: string; category: string })[] }
type GrnItem = Measure & { materialCode: string; description: string; plant: string; code: string; category: string }
type Calculation = Pick<CalculationFees, 'year' | 'mis'> & { categories: { name: string; epr: number | null }[] }
type Selection = { kind: 'business' | 'vendor'; name: string; category: string }

const categories = ['Category I', 'Category II', 'Category III']
const categoryName = (value: string) => /^[IV]+$/.test(value) ? 'Category ' + value : value
const fiscalStart = (year: string | null | undefined) => Number(year?.match(/\b\d{4}\b/)?.[0]) || undefined
const tabs = (['plastic', 'recycled', 'both'] as const).map(value => ({ value, title: label[value] }))
const misNumber = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 })
const dash = '—'
const tonnes = (value: number | string | null | undefined) => value == null ? dash : misNumber.format(Number(value))
const rateText = (value: number | null | undefined) => value == null ? dash : percent.format(value)
const metricHeader = (metric: Metric) => label[metric] + ' (MT)'

function procurementParams(fy: number, filters: typeof defaultConsumptionFilters) {
  const months = Array.from({ length: 12 }, (_, index) =>
    (fy + Number(index >= 9)) + '-' + String((index + 3) % 12 + 1).padStart(2, '0'))
  const { period, part, search } = filters
  const params = new URLSearchParams({ fy: String(fy), search: search.trim() })
  if (period === 'Month') { params.set('from', months[part]); params.set('to', months[part]) }
  if (period === 'Quarterly') { params.set('from', months[part * 3]); params.set('to', months[part * 3 + 2]) }
  if (period === 'YTD') params.set('to', months[part])
  return params
}

function Mis({ title, headers, children }: { title: string; headers: string[]; children: ReactNode }) {
  return <div className="consumption-mis packaging-mis">
    <div className="consumption-mis-scroll" tabIndex={0} role="region" aria-label={title}>
      <table aria-label={title}>
        <thead><tr><th scope="col">Category</th>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  </div>
}

function CategoryControl({ value, change, options, title }: { value: string; change: (value: string) => void; options: string[]; title: string }) {
  return <Tabs label={title} value={value || 'all'} onValueChange={option => change(option === 'all' ? '' : option)}
    tabs={[{ value: 'all', title: 'All categories' }, ...options.map(value => ({ value, title: categoryName(value) }))]}
    containerClassName="packaging-tabs" activeTabClassName="packaging-tab-active" />
}

function PackagingDetails({ selection, consumptionParams, procuredParams, factor, view, close }: {
  selection: Selection; consumptionParams: URLSearchParams; procuredParams: URLSearchParams | undefined
  factor: number; view: View; close: () => void
}) {
  const business = selection.kind === 'business'
  const params = new URLSearchParams(business ? consumptionParams : procuredParams)
  if (business) {
    params.set('itemDivision', selection.name)
    params.set('itemCategory', selection.category)
  } else {
    params.set('vendor', selection.name)
    if (selection.category) params.set('category', selection.category)
  }
  const query = useQuery<{ items: ConsumptionData['items'] } | { grn: GrnItem[] }>({
    queryKey: ['packaging-detail', selection.kind, params.toString()], queryFn: ({ signal }) =>
    business ? api<ConsumptionData>('consumption?' + params, signal).then(result => ({ items: result.items }))
      : api<GrnItem[]>('packaging-procured?' + params, signal).then(grn => ({ grn })) })
  const items = query.data && 'items' in query.data ? query.data.items : []
  const grn = query.data && 'grn' in query.data ? query.data.grn : []
  const metrics = selectedMetrics(view)
  const table: Table = {
    title: (business ? 'Business code ' : '') + selection.name + (selection.category ? ' · ' + categoryName(selection.category) : ''),
    source: business ? 'BOM' : 'GRN Dump',
    total: business && query.data ? items.reduce((sum, item) => sum + item.fp * factor, 0) : undefined,
    columns: business ? ['Material code', 'Finished good description', 'Category', 'MOC', 'Footprint (MT)']
      : ['Material Code', 'Material Description', 'Category', 'Plant', 'Vendor Code', ...metrics.map(metricHeader)],
    rows: business ? items.map(row => ({ labels: [row.fg ?? dash, row.description ?? dash, categoryName(row.category), row.moc], values: [row.fp * factor] }))
      : grn.map(row => ({ labels: [row.materialCode || dash, row.description || dash, row.category, row.plant || dash, row.code || dash], values: metrics.map(metric => row[metric]) })),
  }
  return <DetailDialog table={table} close={close} status={query.isPending ? <span role="status">Loading details…</span> :
    query.isError ? <span role="alert">Could not load details. <button onClick={() => query.refetch()}>Retry</button></span> : undefined} />
}

export function PackagingDashboard() {
  const [draft, setDraft] = useState(defaultConsumptionFilters)
  const [applied, setApplied] = useState(defaultConsumptionFilters)
  const [view, setView] = useState<View>('both')
  const [businessCategory, setBusinessCategory] = useState('')
  const [vendorCategory, setVendorCategory] = useState('')
  const [selection, select] = useState<Selection | null>(null)
  const consumptionParams = new URLSearchParams({ fy: applied.fy, division: applied.division, state: applied.state, search: applied.search.trim() })
  const consumption = useQuery({ queryKey: ['consumption', consumptionParams.toString()],
    queryFn: ({ signal }) => api<ConsumptionData>('consumption?' + consumptionParams, signal) })
  const years = useQuery({ queryKey: ['years'], queryFn: ({ signal }) => api<number[]>('years', signal) })
  const calculation = useQuery({ queryKey: ['packaging-calculation'], queryFn: ({ signal }) => api<Calculation>('packaging-calculation', signal) })
  const data = consumption.data
  const filterYears = [...new Set([...(data?.years ?? []), ...(years.data ?? [])
    .filter(year => !data?.years.some(value => fiscalStart(value) === year))
    .map(year => 'FY ' + year + '-' + String(year + 1).slice(-2))])].sort().reverse()
  const selectedYear = applied.fy || data?.fy || filterYears[0] || ''
  const fy = fiscalStart(selectedYear)
  const unavailableScope = Boolean(applied.division || applied.state)
  const procuredParams = fy && years.data?.includes(fy) && !unavailableScope ? procurementParams(fy, applied) : undefined
  const procurement = useQuery({ queryKey: ['packaging-procured', procuredParams?.toString()], enabled: Boolean(procuredParams),
    queryFn: ({ signal }) => api<ProcurementData>('packaging-procured?' + procuredParams, signal) })
  const procured = procuredParams ? procurement.data : undefined
  const factor = consumptionPeriodFactor(applied)
  const metrics = selectedMetrics(view)
  const footprintCategories = [...new Set(['I', 'II', 'III', ...(data?.categories ?? []).map(row => row.name)])]
  const procCategories = [...categories, ...(procured?.categories.some(row => row.name === 'Other / uncategorized' && row.total.records)
    ? ['Other / uncategorized'] : [])]
  const consumptionAvailable = Boolean(data && data.years.includes(selectedYear))
  const consumptionMis = fy && fiscalStart(calculation.data?.year) === fy ? calculation.data?.mis : undefined
  const validationInScope = Boolean(procured && applied.period === 'Full year' && !applied.search.trim() &&
    fiscalStart(calculation.data?.year) === fy)
  const effectiveBusinessCategory = footprintCategories.includes(businessCategory) ? businessCategory : ''
  const effectiveVendorCategory = procCategories.includes(vendorCategory) ? vendorCategory : ''
  const businessRows = (data?.details ?? []).map(row => ({
    name: row.division, category: categoryName(row.category), values: { footprint: row.fp * factor },
  }))
  const businessTotal = businessRows.reduce((total, row) => total +
    (!effectiveBusinessCategory || row.category === categoryName(effectiveBusinessCategory) ? row.values.footprint : 0), 0)
  const vendorRows = (procured?.vendors ?? []).map(row => ({
    name: row.vendor, category: row.category,
    values: { plastic: row.plastic == null ? null : Number(row.plastic), recycled: row.recycled == null ? null : Number(row.recycled) },
  }))
  const update = (next: typeof defaultConsumptionFilters) => { select(null); setApplied(next) }
  const openBusiness = (name: string) => select({ kind: 'business', name, category: effectiveBusinessCategory })
  const openVendor = (name: string) => select({ kind: 'vendor', name, category: effectiveVendorCategory })
  const procuredStatus = unavailableScope ? 'GRN has no Business Code or State field for this filter.' :
    years.isError || procurement.isError ? 'Could not load procurement data.' :
      years.isPending || (procuredParams && procurement.isPending) ? 'Loading procurement data…' :
        !procuredParams ? 'No procurement import for the selected financial year.' : 'No vendors match these filters.'
  return <main className="fp consumption packaging-dashboard">
    <div className="fp-banner">
      <h1>Plastic Packaging Dashboard</h1>
      <ConsumptionFilters dashboard draft={draft} applied={applied} change={patch => setDraft(old => ({ ...old, ...patch }))}
        apply={() => update(draft)} reset={() => { setDraft(defaultConsumptionFilters); update(defaultConsumptionFilters) }}
        fy={selectedYear} years={filterYears} codes={data?.codes ?? []} states={data?.stateOptions ?? []} stateYearKnown={data?.stateYearKnown ?? false} />
    </div>
    <div className="consumption-metrics packaging-metrics">
      {[
        { title: 'Total Plastic Packaging Consumption', value: consumptionAvailable ? (data?.total ?? 0) * factor : null, Icon: Package,
          detail: consumption.isPending ? 'Loading BOM footprint…' : consumption.isError ? 'Could not load BOM footprint.' :
            consumptionAvailable ? 'BOM footprint' : 'No BOM import for this financial year.' },
        { title: 'Total Plastic Packaging Procured', value: procured?.total.plastic, Icon: ShoppingCart, detail: procured ? 'GRN plastic quantity' : procuredStatus },
      ].map(({ title, value, Icon, detail }, index) => <article className={'fp-metric' + (index === 0 ? ' total' : '')} key={title}>
        <b><Icon aria-hidden="true" />{title}</b>
        <strong>{value == null ? dash : <><KpiNumber value={Number(value)} places={2} /> <span className="fp-unit">MT</span></>}</strong>
        <small>{detail}</small>
      </article>)}
    </div>
    <section className="fp-card consumption-card" aria-labelledby="packaging-category">
      <header className="fp-head"><h2 id="packaging-category"><Layers aria-hidden="true" />Target vs Achieved Analysis</h2></header>
      <div className="packaging-columns">
        <div>
          <div className="packaging-mis-heading"><h3>Consumption MIS</h3></div>
          {consumptionMis ?
            <Mis title="Consumption category MIS" headers={['Consumption (MT)', ...consumptionMis.headers]}>
              {consumptionMis.rows.map(({ name, consumption, values }) => <tr key={name}><th scope="row">{name}</th>
                <td>{tonnes(consumption)}</td>
                {values.map((value, index) => <td key={consumptionMis.headers[index]}
                  className={consumptionMis.headers[index] === 'Gap (%)' && value != null && value > 0 ? 'fp-positive-gap' : undefined}>
                  {rateText(value)}
                </td>)}
              </tr>)}
            </Mis>
          : calculation.isPending ? <p className="packaging-note" role="status">Loading Calculation MIS?</p> :
            calculation.isError ? <p className="packaging-note" role="alert">Could not load Calculation MIS. <button type="button" onClick={() => calculation.refetch()}>Retry</button></p> :
            <p className="packaging-note" role="status">No Calculation MIS for this financial year.</p>}
        </div>
        <div>
          <div className="packaging-mis-heading">
            <h3>Procurement MIS</h3>
            <Tabs tabs={tabs} value={view} onValueChange={setView} label="Procurement measure"
              containerClassName="packaging-tabs" activeTabClassName="packaging-tab-active" />
          </div>
          <Mis title="Procurement category MIS" headers={[...metrics.map(metricHeader), 'EPR Validation (%)', 'UReP Validation']}>
            {categories.map(name => {
              const total = procured?.categories.find(row => row.name === name)?.total
              const validation = validationInScope ? calculation.data?.categories.find(row => row.name === name) : undefined
              return <tr key={name}><th scope="row">{name}</th>
                {metrics.map(metric => <td key={metric}>{tonnes(total?.[metric])}</td>)}
                <td className={validation?.epr != null && Math.abs(validation.epr) > .4 ? 'packaging-epr-alert' : undefined}>
                  {rateText(validation?.epr)}
                </td><td>0</td></tr>
            })}
          </Mis>
        </div>
      </div>
    </section>
    <section className="fp-card consumption-card" aria-labelledby="packaging-ranking">
      <header className="fp-head"><h2 id="packaging-ranking"><Building2 aria-hidden="true" />Business and Vendor Analysis</h2></header>
      <div className="packaging-columns">
        <div className="packaging-chart-panel" role="region" aria-labelledby="packaging-business-chart">
          <header className="packaging-chart-heading">
            <h3 id="packaging-business-chart">Businesses by footprint</h3>
            {consumptionAvailable && <span className="packaging-business-total">Total <strong>{tonnes(businessTotal)} MT</strong></span>}
          </header>
          <CategoryControl title="Business category" value={effectiveBusinessCategory} change={setBusinessCategory} options={footprintCategories} />
          <PackagingRanking name="Business footprint chart" rows={businessRows} measures={['footprint']} select={openBusiness} footprintTotal={businessTotal}
            categories={(effectiveBusinessCategory ? [effectiveBusinessCategory] : footprintCategories).map(categoryName)}
            empty={<p className="packaging-note">{consumption.isPending ? 'Loading business footprint…' : 'No business footprint for this selection.'}
              {consumption.isError && <button onClick={() => consumption.refetch()}>Retry consumption</button>}</p>} />
        </div>
        <div className="packaging-chart-panel packaging-vendor-panel" role="region" aria-labelledby="packaging-vendor-chart">
          <PackagingRanking name="Top 10 procurement vendors chart" rows={vendorRows} measures={metrics} select={openVendor}
            categories={effectiveVendorCategory ? [effectiveVendorCategory] : procCategories}
            renderHeader={totals => <>
              <header className="packaging-chart-heading packaging-vendor-heading">
                <h3 id="packaging-vendor-chart">Top 10 vendors by {view === 'recycled' ? 'recycled quantity' : 'plastic quantity'}</h3>
                {metrics.some(metric => totals[metric] != null) && <div className="packaging-vendor-total" aria-label="Top 10 vendor totals">
                  {metrics.map(metric => <span key={metric}>{metrics.length > 1 ? label[metric] : 'Total'}
                    {' '}<strong>{totals[metric] == null ? dash : tonnes(totals[metric]) + ' MT'}</strong>
                  </span>)}
                </div>}
              </header>
              <CategoryControl title="Vendor category" value={effectiveVendorCategory} change={setVendorCategory} options={procCategories} />
            </>}
            empty={<p className="packaging-note" role="status">{procuredStatus}
              {(years.isError || procurement.isError) && <button onClick={() => years.isError ? years.refetch() : procurement.refetch()}>Retry</button>}</p>} />
        </div>
      </div>
    </section>
    {selection && <PackagingDetails selection={selection} consumptionParams={consumptionParams} procuredParams={procuredParams}
      factor={factor} view={view} close={() => select(null)} />}
  </main>
}
