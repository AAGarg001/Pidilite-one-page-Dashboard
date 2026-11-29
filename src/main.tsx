import { ExportingDashboard } from './chartReveal'
import { exportDashboard } from './dashboardExport'
import { Intro, shouldPlayIntro } from './Intro'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/geist'
import { Composition } from './RechartsViews'
import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'motion/react'
import countUpModule from 'react-countup'
import { ArrowDown, Database, FileText, ImageDown, Info, Layers3, Package, Recycle, X } from 'lucide-react'
import { Button } from './components/ui/button'
import { Sidebar } from './Sidebar'
import { Trend, Distribution } from './Visuals'
import { Pivot } from './Pivot'
import { api, format, label, metrics, state, type Pair, type Summary } from './model'
import './styles.css'

const CountUp = (countUpModule as typeof countUpModule & { default?: typeof countUpModule }).default ?? countUpModule
const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })
function Definitions({ data, dialog }: { data: Summary | undefined; dialog: React.RefObject<HTMLDialogElement | null> }) {
  const metadata = data?.metadata
  return <dialog ref={dialog} className="definitions" aria-labelledby="definitions-title" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
    <div className="drawer-content">
      <div className="panel-header"><h2 id="definitions-title"><Database />Data &amp; definitions</h2><Button aria-label="Close definitions" onClick={() => dialog.current?.close()}><X /></Button></div>
      <dl>
        <dt>Plastic quantity</dt><dd>Sum of valid values from Plastic Quantity (in MT).</dd>
        <dt>Recycled quantity</dt><dd>Sum of valid values from Recycled qty (in MT).</dd>
        <dt>Financial year</dt><dd>April through March, based on GRN date. All quantities are in metric tonnes (MT).</dd>
        <dt>Categories</dt><dd>FY totals include Categories I–III and other source categories. NA, NP, and blank remain identifiable in the source audit.</dd>
        <dt>Zero and missing values</dt><dd>0 MT is an observed numeric total. “No valid quantity” means records exist with no numeric value for that metric. “No records” means no matching source lines.</dd>
        {metadata && <><dt>Workbook source</dt><dd>{metadata.filename}<br />{metadata.source}<br />{metadata.minDate} to {metadata.maxDate}</dd>
          <dt>Latest import</dt><dd>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(metadata.importedAt))} IST<br />
            {format(metadata.audit.accepted as number)} source rows accepted</dd>
          <dt>Import audit</dt><dd>{String(metadata.audit.invalidDate)} invalid dates · {String(metadata.audit.monthMismatch)} month mismatches<br />
            {format((metadata.audit.invalid as Record<string, number>).plastic)} nonnumeric plastic values</dd>
          <dt>Reconciliation reference</dt><dd>Sheet1 displays a recycled grand total of 720.5474265 MT in the supplied workbook.</dd></>}
      </dl>
    </div>
  </dialog>
}
function KPIs({ data, fy, animate }: { data: Summary; fy: number; animate: boolean }) {
  const reduced = useReducedMotion()
  const values: { name: string; pair: Pair }[] = [{ name: 'Total', pair: data.total }, ...data.categories.slice(0, 3).map(row => ({ name: row.name, pair: row.total }))]
  return <section className="kpis" id="overview" aria-label="Procurement overview">
    {metrics.map((metric, row) => <div key={metric} className={'kpi-group ' + metric}>
      <div className="group-heading">{metric === 'plastic' ? <Package /> : <Recycle />}<h2>{label[metric]} Quantity</h2><span /></div>
      <div className="kpi-grid">{values.map(({ name, pair }, index) => <motion.article key={name} className={'kpi-card ' + (index === 0 ? 'kpi-total' : '')}
        initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, delay: (row * 4 + index) * 0.035 }}>
        <div className="kpi-label">{index === 0 ? 'Total ' + label[metric] + ' Qty' : name}{index === 0 ? <details className="kpi-help"><summary aria-label={label[metric] + ' total category detail'}><Info /></summary><div className="kpi-popover">Includes all categories.{data.other.map(item => <div key={item.name}>{item.name} · {state(item.total, metric)}</div>)}</div></details> : <span className="metric-icon">{metric === 'plastic' ? <Layers3 /> : <Recycle />}</span>}</div>
        <div className="kpi-number"><span className="sr-only">{state(pair, metric)}</span><span aria-hidden="true">{pair[metric] == null ? '—' : !animate || reduced || Math.abs(Number(pair[metric])) < 0.005 ? format(pair[metric]) :
          <CountUp key={fy} end={Number(pair[metric])} duration={1.25} decimals={2} formattingFn={format} />}{pair[metric] != null && <small>MT</small>}</span></div>
        {pair[metric] == null && <div className="muted">{state(pair, metric)}</div>}
      </motion.article>)}</div>
    </div>)}
  </section>
}
function App() {
  const [introShowing, setIntroShowing] = useState(shouldPlayIntro)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pidilite-sidebar') === 'collapsed')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const report = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const reduced = useReducedMotion()
  const years = useQuery({ queryKey: ['years'], queryFn: ({ signal }) => api<number[]>('years', signal) })
  const fy = years.data?.[0]
  const summary = useQuery({ queryKey: ['summary', fy], queryFn: ({ signal }) => api<Summary>('summary?fy=' + fy, signal), enabled: !!fy })
  const error = years.error || summary.error
  async function runExport(format: 'pdf' | 'png') {
    if (!fy || !report.current || exporting) return
    setExportError('')
    setExporting(true)
    try {
      // Allow ECharts and Recharts to mount and measure charts below the fold.
      await new Promise<void>(resolve => window.setTimeout(resolve, 280))
      if (report.current) await exportDashboard(report.current, fy, format)
    } catch {
      setExportError('The dashboard could not be downloaded. Please try again.')
    } finally {
      setExporting(false)
    }
  }
  return <><div inert={introShowing && !reduced} className={'workspace' + (collapsed ? ' rail-collapsed' : '')}>
    <Sidebar collapsed={collapsed} toggle={() => { localStorage.setItem('pidilite-sidebar', collapsed ? 'expanded' : 'collapsed'); setCollapsed(!collapsed) }} />
    <div className="workspace-main"><header className="topbar"><div className="topbar-inner">
      <span className="workspace-label">Procurement <span>/</span> Dashboard</span>
      <div className="top-actions">
        <Button className="definitions-button" aria-label="Data &amp; definitions" onClick={() => dialog.current?.showModal()}><Info /><span>Data &amp; definitions</span></Button>
        <div className="report-downloads" aria-label="Download dashboard">
          <Button className="pdf-download" aria-label="Download dashboard PDF" disabled={exporting || !summary.data} onClick={() => runExport('pdf')}><FileText /><span>PDF</span></Button>
          <Button className="image-download" aria-label="Download dashboard image" disabled={exporting || !summary.data} onClick={() => runExport('png')}><ImageDown /><span>PNG</span></Button>
        </div>
      </div>
    </div></header>
    <ExportingDashboard.Provider value={exporting}><main id="dashboard-report" ref={report}>
      {exportError && <p role="alert" className="export-status" data-export-hide>{exportError}</p>}
      {exporting && <p role="status" className="export-status" data-export-hide>Preparing dashboard download?</p>}
      {error ? <section className="panel placeholder" role="alert"><h1>Procurement data unavailable</h1><p>{error.message}</p><Button onClick={() => years.error ? years.refetch() : summary.refetch()}>Retry</Button></section>
        : !summary.data || !fy ? <section className="panel placeholder" role="status"><p>Loading procurement data…</p></section>
          : <><KPIs data={summary.data} fy={fy} animate={!introShowing && !exporting} /><Composition data={summary.data} /><Trend data={summary.data} /><Distribution key={fy} data={summary.data} />
            <Pivot key={fy} fy={fy} months={summary.data.months} /></>}
      <footer><span>Pidilite · Plastic Procurement</span><a href="#overview">Back to overview <ArrowDown className="rotate-180" /></a></footer>
    </main></ExportingDashboard.Provider></div>
    <Definitions data={summary.data} dialog={dialog} />
  </div><Intro onDone={() => setIntroShowing(false)} /></>
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><App /></QueryClientProvider>)
