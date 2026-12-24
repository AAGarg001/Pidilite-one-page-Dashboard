import { ProcurementSkeleton, SectionSkeleton } from './FootprintSkeleton'
import { Upcoming } from './Upcoming'
import { DataUpload } from './DataUpload'
import { Report } from './Report'
import { Consumption } from './Consumption'
import { PackagingDashboard } from './PackagingDashboard'
import { ExportingDashboard } from './chartReveal'
import { exportDashboard } from './dashboardExport'
import { DownloadToast } from './DownloadToast'
import { Intro, shouldPlayIntro } from './Intro'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/geist'
import { Composition } from './RechartsViews'
import { Targets } from './Targets'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useReducedMotion } from 'motion/react'
import { ArrowDown, CalendarDays, CalendarRange, Database, FileText, ImageDown, Info, Layers3, RefreshCw, X } from 'lucide-react'
import { Button } from './components/ui/button'
import { Tabs } from './components/ui/tabs'
import { Sidebar } from './Sidebar'
import { Trend, Distribution } from './Visuals'
import { Pivot } from './Pivot'
import { Footprint, useFootprint } from './Footprint'
import { api, format, fyLabel, monthLabel, type Summary } from './model'
import './styles.css'
import './procured-theme.css'
import { Users } from './Users'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })
const periodOptions = [
  { value: 'fy', title: 'Financial Year' },
  { value: 'month', title: 'Month' },
  { value: 'quarter', title: 'Quarterly' },
  { value: 'ytd', title: 'YTD' },
] as const
type Period = typeof periodOptions[number]['value']
function Definitions({ data, dialog }: { data: Summary | undefined; dialog: React.RefObject<HTMLDialogElement | null> }) {
  const metadata = data?.metadata
  return <dialog ref={dialog} className="definitions" aria-labelledby="definitions-title" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
    <div className="drawer-content">
      <div className="panel-header"><h2 id="definitions-title"><Database />Data &amp; definitions</h2><Button aria-label="Close definitions" onClick={() => dialog.current?.close()}><X /></Button></div>
      <dl>
        <dt>Plastic quantity</dt><dd>Sum of valid values from Plastic Quantity (in MT).</dd>
        <dt>Recycled quantity</dt><dd>Sum of valid values from {metadata?.recycledHeader ?? 'Recycled qty (in MT)'}.</dd>
        <dt>Financial year</dt><dd>April through March, based on GRN date. All quantities are in metric tonnes (MT).</dd>
        <dt>Categories</dt><dd>FY totals include Categories I–III and other source categories. NA, NP, and blank remain identifiable in the source audit.</dd>
        <dt>Zero and missing values</dt><dd>0 MT is an observed numeric total. “No valid quantity” means records exist with no numeric value for that metric. “No records” means no matching source lines.</dd>
        {metadata && <><dt>Workbook source</dt><dd>{metadata.filename}<br />{metadata.source}<br />{metadata.minDate} to {metadata.maxDate}</dd>
          <dt>Latest import</dt><dd>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(metadata.importedAt))} IST<br />
            {format(metadata.audit.accepted as number)} source rows accepted</dd>
          <dt>Import audit</dt><dd>{String(metadata.audit.invalidDate)} invalid dates · {String(metadata.audit.monthMismatch)} month mismatches<br />
            {format((metadata.audit.invalid as Record<string, number>).plastic)} nonnumeric plastic values</dd></>}
      </dl>
    </div>
  </dialog>
}
function App() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const update = () => setHash(location.hash)
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  const procured = hash === '#procured' || hash === '#overview'
  const isFootprint = !hash || hash === '#dashboard'
  const [introShowing, setIntroShowing] = useState(shouldPlayIntro)
  const footprint = useFootprint(isFootprint)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pidilite-sidebar') === 'collapsed')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const report = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const reduced = useReducedMotion()
  const years = useQuery({ enabled: procured, queryKey: ['years'], queryFn: ({ signal }) => api<number[]>('years', signal) })
  const [selectedYear, setSelectedYear] = useState<number>()
  const [period, setPeriod] = useState<Period>('fy')
  const [monthIndex, setMonthIndex] = useState(0)
  const [quarter, setQuarter] = useState(0)
  const fy = years.data?.length ? selectedYear ?? years.data[0] : undefined
  const months = fy ? Array.from({ length: 12 }, (_, index) =>
    `${fy + Math.floor((index + 3) / 12)}-${String((index + 3) % 12 + 1).padStart(2, '0')}`) : []
  const params = new URLSearchParams({ fy: String(fy) })
  if (fy && (period === 'month' || period === 'quarter')) {
    params.set('from', months[period === 'month' ? monthIndex : quarter * 3])
    params.set('to', months[period === 'month' ? monthIndex : quarter * 3 + 2])
  }
  if (period === 'ytd') params.set('ytd', '1')
  const summary = useQuery({ queryKey: ['summary', params.toString()], queryFn: ({ signal }) => api<Summary>('summary?' + params, signal), enabled: procured && !!fy })
  const activeMonths = summary.data?.months
  const periodLabel = activeMonths?.length
    ? [activeMonths[0], ...(activeMonths.length > 1 ? [activeMonths[activeMonths.length - 1]] : [])].map(month => monthLabel(month)).join(' – ')
    : ''
  const error = years.error || summary.error
  function resetFilters() {
    setSelectedYear(undefined)
    setPeriod('fy')
    setMonthIndex(0)
    setQuarter(0)
  }
  async function runExport(format: 'pdf' | 'png') {
    const target = procured ? report.current : document.getElementById('dashboard-page-export')
    if (!target || (procured && !fy) || exporting) return
    setExportError('')
    setExporting(true)
    try {
      // Allow ECharts and Recharts to mount and measure charts below the fold.
      await new Promise<void>(resolve => window.setTimeout(resolve, 280))
      await exportDashboard(target, procured && fy ? fy : hash.slice(1) || 'dashboard', format)
    } catch {
      setExportError('The dashboard could not be downloaded. Please try again.')
    } finally {
      setExporting(false)
    }
  }
  return <><div inert={introShowing && !reduced} className={'workspace' + (collapsed ? ' rail-collapsed' : '') + (procured ? ' workspace-procured' : '')}>
    <Sidebar active={procured ? "#procured" : hash || "#dashboard"} collapsed={collapsed} toggle={() => { localStorage.setItem('pidilite-sidebar', collapsed ? 'expanded' : 'collapsed'); setCollapsed(!collapsed) }} />
    <div className="workspace-main">{procured ? <><header className="topbar"><div className="topbar-inner">
      <span className="workspace-label">Plastic Packaging <span>/</span> Procured</span>
      <div className="top-actions">
        <Button className="definitions-button" aria-label="Data &amp; definitions" onClick={() => dialog.current?.showModal()}><Info /><span>Data &amp; definitions</span></Button>
        <div className="report-downloads" aria-label="Download dashboard">
          <Button className="pdf-download" aria-label="Download dashboard PDF" disabled={exporting || !summary.data} onClick={() => runExport('pdf')}><FileText /><span>PDF</span></Button>
          <Button className="image-download" aria-label="Download dashboard image" disabled={exporting || !summary.data} onClick={() => runExport('png')}><ImageDown /><span>PNG</span></Button>
        </div>
      </div>
    </div></header>
    <ExportingDashboard.Provider value={exporting}><main id="dashboard-report" ref={report}>
      <div className="dashboard-hero">
        <h1 className="dashboard-title">Plastic Packaging Procurement Dashboard</h1>
      {fy && <section id="overview" className="panel period-filters" aria-label="Dashboard period filters">
        <label className="period-year"><span className="filter-caption"><CalendarDays aria-hidden="true" />Financial Year</span><select aria-label="Financial year" value={fy} onChange={event => setSelectedYear(Number(event.target.value))}>
          {years.data?.map(year => <option key={year} value={year}>{fyLabel(year)}</option>)}
        </select></label>
        <div className="period-choice">
          <span className="filter-caption"><Layers3 aria-hidden="true" />Period</span>
          <Tabs tabs={periodOptions} label="Period" value={period} onValueChange={setPeriod}
            containerClassName="grid grid-cols-4 overflow-visible rounded-[11px] border border-[#d3deef] bg-[#eef3f9] p-[3px]"
            tabClassName="min-h-9 rounded-lg px-[3px] py-0 text-xs leading-tight font-semibold max-[480px]:text-[11px] [&>span]:text-[#142341] data-[state=on]:[&>span]:text-white"
            activeTabClassName="pointer-events-none rounded-lg [background:var(--filter-accent)] dark:[background:var(--filter-accent)] shadow-[0_3px_7px_#0b58cd32]" />
        </div>
        <div className="period-dates">
        {period === 'month' && <label className="period-detail"><span className="filter-caption"><CalendarDays aria-hidden="true" />Month</span><select aria-label="Month" value={monthIndex} onChange={event => setMonthIndex(Number(event.target.value))}>
          {months.map((month, index) => <option key={month} value={index}>{monthLabel(month)}</option>)}
        </select></label>}
        {period === 'quarter' && <label className="period-detail"><span className="filter-caption"><CalendarDays aria-hidden="true" />Quarter</span><select aria-label="Quarter" value={quarter} onChange={event => setQuarter(Number(event.target.value))}>
          {[0, 1, 2, 3].map(index => <option key={index} value={index}>Q{index + 1} · {monthLabel(months[index * 3], false)}–{monthLabel(months[index * 3 + 2], false)}</option>)}
        </select></label>}
        <div className="period-range">
          <span className="filter-caption"><CalendarRange aria-hidden="true" />Date Range</span>
          <strong aria-live="polite" aria-busy={summary.isPending}>{summary.isPending ? <SectionSkeleton label="Loading date range" compact /> : periodLabel || "Unavailable"}</strong>
        </div>
        </div>
        <Button className="reset-filters" onClick={resetFilters}><RefreshCw aria-hidden="true" />Reset Filters</Button>
      </section>}
      </div>
      {exportError && <p role="alert" className="export-status" data-export-hide>{exportError}</p>}
      {exporting && <p role="status" className="export-status" data-export-hide>Preparing dashboard download?</p>}
      {error ? <section className="panel placeholder" role="alert"><h2>Procurement data unavailable</h2><p>{error.message}</p><Button onClick={() => years.error ? years.refetch() : summary.refetch()}>Retry</Button></section>
        : years.data?.length === 0 ? <section className="panel placeholder" role="status">
            <h2>No procurement data imported yet</h2>
            <p>Once the procurement workbook has been imported, refresh to load the dashboard.</p>
            <Button disabled={years.isFetching} onClick={() => years.refetch()}><RefreshCw />Refresh</Button>
          </section>
        : !summary.data || !fy ? <ProcurementSkeleton />
          : <><Composition data={summary.data} />{summary.data.targets?.length ? <Targets rows={summary.data.targets} periodLabel={periodLabel} fullYear={summary.data.months.length === 12 && period === 'fy'} /> : null}
            <Pivot key={params.toString()} fy={fy} months={summary.data.months} />
            <Trend data={summary.data} /><Distribution key={`distribution-${params}`} data={summary.data} /></>}
      <footer><span>Pidilite · Plastic Procurement</span><a href="#overview">Back to overview <ArrowDown className="rotate-180" /></a></footer>
    </main></ExportingDashboard.Provider></> : <>
      <header className="topbar"><div className="topbar-inner">
        <div className="report-downloads" aria-label="Download page" style={{ marginInlineStart: 'auto' }}>
          <Button className="pdf-download" aria-label="Download page PDF" disabled={exporting} onClick={() => runExport('pdf')}><FileText /><span>PDF</span></Button>
          <Button className="image-download" aria-label="Download page PNG" disabled={exporting} onClick={() => runExport('png')}><ImageDown /><span>PNG</span></Button>
        </div>
      </div></header>
      {exportError && <p role="alert">{exportError}</p>}
      <ExportingDashboard.Provider value={exporting}><div id="dashboard-page-export">
        {hash === "#users" ? <Users /> : isFootprint ? <Footprint query={footprint} /> : hash === '#packaging' ? <PackagingDashboard /> : hash === '#consumption' ? <Consumption /> : hash === '#upload' ? <DataUpload /> : hash === '#report' ? <Report /> : <Upcoming route={hash} />}
      </div></ExportingDashboard.Provider>
    </>}</div>
    <Definitions data={summary.data} dialog={dialog} />
  </div>{introShowing && <Intro onDone={() => setIntroShowing(false)} />}</>
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><App /><DownloadToast /></QueryClientProvider>)
