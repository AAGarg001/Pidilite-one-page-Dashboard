import { Switch, views } from './components/ui/switch'
import { MonthlyChart } from './RechartsViews'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChartNoAxesColumnIncreasing, Building2, Layers3, FileSpreadsheet, FileText, X } from 'lucide-react'
import { Chart, type ChartOption } from './Chart'
import { Button } from './components/ui/button'
import { Dropdown } from './components/ui/dropdown'
import { exportMaterials } from './materialExport'
import { type Metric, type Pair, type QuantityRow, type Summary, type View, colors, format, label, monthLabel, selectedMetrics, state } from './model'

type Point = { dataIndex: number; seriesName: string }
type TooltipValue = Point | Point[]
const firstPoint = (value: TooltipValue) => Array.isArray(value) ? value[0] : value
const grid = { left: 16, right: 24, top: 29, bottom: 22, outerBoundsMode: 'same' as const, outerBoundsContain: 'axisLabel' as const }
const axis = {
  type: 'value', name: 'MT', nameTextStyle: { color: '#586980' },
  axisLabel: { formatter: (n: number) => format(n), color: '#586980' },
  splitLine: { lineStyle: { color: '#e9eef5' } },
}
const safe = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
const number = (value: string | null) => value == null ? null : Number(value)

const viewOptions = [...views]
function ChartValues({ rows, view }: { rows: { name: string; pair: Pair }[]; view: View }) {
  const measures = selectedMetrics(view)
  return <details className="chart-values"><summary>View exact quantities</summary><ul className="value-cards">
    {rows.map(row => <li key={row.name}><strong>{row.name}</strong>{measures.map(metric => <span className={"month-value " + metric} key={metric}><small>{label[metric]}</small><strong>{state(row.pair, metric)}</strong></span>)}</li>)}
  </ul></details>
}
function tooltipRows(name: string, pair: Pair, measures: Metric[]) {
  return [safe(name), ...measures.map(metric => label[metric] + ': ' + state(pair, metric))].join('<br>')
}
function bars(values: Pair[], measures: Metric[], peak = false, horizontal = false) {
  return measures.map(metric => {
    const data = values.map(pair => number(pair[metric]))
    const highest = Math.max(...data.filter((n): n is number => n != null))
    const index = data.indexOf(highest)
    return {
      name: label[metric], type: 'bar', data, barMaxWidth: 27,
      itemStyle: { color: colors[metric], borderRadius: 3 },
      markPoint: {
        symbol: 'circle', symbolSize: 7, label: { show: false },
        data: [
          ...data.flatMap((value, i) => value === 0 ? [{ name: 'Observed zero', coord: horizontal ? [0, i] : [i, 0], value: 0 }] : []),
          ...(peak && highest > 0 ? [{ name: 'Peak', coord: [index, highest], value: highest }] : []),
        ],
      },
    }
  })
}
export function Trend({ data }: { data: Summary }) {
  const [view, setView] = useState<View>('both')
  const [split, setSplit] = useState(false)
  const [style, setStyle] = useState<'bars' | 'line'>('line')
  const measures = selectedMetrics(view)
  return <section className="panel trend-panel">
    <div className="panel-header"><div><h2><ChartNoAxesColumnIncreasing />Monthly Procurement Trend</h2><p>Selected period &middot; Metric tonnes</p></div>
      <div className="controls"><Switch name="Trend quantity" options={viewOptions} value={view} onChange={value => { setView(value); setSplit(false) }} />
        <Switch name="Trend chart style" options={[{ value: 'bars', label: 'Bars' }, { value: 'line', label: 'Line' }]} value={style} onChange={setStyle} />
        <Button aria-pressed={split} onClick={() => { setView('both'); setSplit(!split) }}>Separate scales</Button></div></div>
    <div className="legend">{measures.map(metric => <span key={metric}><i style={{ background: style === 'line' ? (metric === 'plastic' ? '#5279ef' : '#00677e') : colors[metric] }} />{label[metric]} quantity</span>)}</div>
    {split ? <div className="split">{measures.map(metric => <div key={metric}><h3>{label[metric]} (MT)</h3><MonthlyChart months={data.months} values={data.values} measures={[metric]} kind={style} featured height={240} name={label[metric] + ' monthly trend'} /></div>)}</div>
      : <MonthlyChart months={data.months} values={data.values} measures={measures} kind={style} featured height={330} name={data.months.length === 12 ? 'Monthly procurement trend, April through March' : 'Monthly procurement trend, selected period'} />}
    <ChartValues view={view} rows={data.months.map((month, i) => ({ name: monthLabel(month, false), pair: data.values[i] }))} />
  </section>
}
function horizontal(names: string[], pairs: Pair[], measures: Metric[], selected: number, vendorCounts?: number[]): ChartOption {
  return {
    grid: { ...grid, top: 13, right: 75, bottom: 38 },
    xAxis: { ...axis, name: measures.length > 1 ? 'Quantity (MT)' : label[measures[0]] + ' Quantity (MT)',
      nameLocation: 'middle', nameGap: 29, minInterval: 0.01 }, yAxis: { type: 'category', inverse: true, data: names, axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { width: 135, overflow: 'truncate', color: '#253b61', fontWeight: 650 } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true,
      formatter: (points: TooltipValue) => {
        const point = firstPoint(points)
        if (!point) return ''
        const index = point.dataIndex
        return tooltipRows(names[index], pairs[index], measures) + (vendorCounts ? '<br>Vendors: ' + vendorCounts[index] : '')
      } },
    series: bars(pairs, measures, false, true).map(series => ({ ...series, barMaxWidth: 17, cursor: 'pointer',
      data: series.data.map((value, index) => ({ value, itemStyle: { opacity: selected < 0 || selected === index ? 1 : 0.4 } })),
      itemStyle: { color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [
        { offset: 0, color: series.itemStyle.color }, { offset: 1, color: series.name === 'Plastic' ? '#3489e7' : '#21b3a3' },
      ] }, borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: 'right', color: '#384963', fontSize: 11, fontWeight: 650,
        formatter: ({ value }: { value: number | null }) => value == null ? '' : format(value) },
    })),
  }
}
const byQuantity = (metric: Metric) => (a: QuantityRow, b: QuantityRow) =>
  (b.total[metric] == null ? -Infinity : Number(b.total[metric])) -
  (a.total[metric] == null ? -Infinity : Number(a.total[metric])) || a.name.localeCompare(b.name)

function GroupVendors({ name, vendors, metric, onClose }: {
  name: string; vendors: QuantityRow[]; metric: Metric; onClose: () => void
}) {
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const rows = [...vendors].sort(byQuantity(metric))
  const heading = label[metric] + ' Quantity (MT)'
  const subtitle = `${name} · ${format(rows.length)} ${rows.length === 1 ? 'vendor' : 'vendors'}`
  async function runExport(type: 'excel' | 'pdf') {
    setExporting(true)
    setExportError('')
    try {
      await exportMaterials(type, `pidilite-vendors-${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-${metric}`, subtitle,
        [['vendor', 'Vendor Name'], ['quantity', heading]],
        rows.map(row => ({ vendor: row.name, quantity: row.total[metric] ?? '' })), 'Material Group Vendors', name + ' · Vendor Details')
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Vendor download failed.')
    } finally {
      setExporting(false)
    }
  }
  return <div className="material-content">
    <div className="panel-header">
      <div><h2 id="group-vendors-heading">Material Group Vendors</h2><p>{subtitle}</p></div>
      <div className="material-actions">
        <Button className="excel-download" aria-label="Download vendor details Excel" disabled={exporting || !rows.length} onClick={() => runExport('excel')}><FileSpreadsheet /> Excel</Button>
        <Button className="pdf-download" aria-label="Download vendor details PDF" disabled={exporting || !rows.length} onClick={() => runExport('pdf')}><FileText /> PDF</Button>
        <Button aria-label="Close vendor details" autoFocus onClick={onClose}><X /></Button>
      </div>
    </div>
    {exporting && <p className="material-status" role="status">Preparing vendor download…</p>}
    {exportError && <p className="material-status" role="alert">{exportError}</p>}
    <div className="material-table-wrap" tabIndex={0} role="region" aria-label="Vendors in material group">
      <table>
        <thead><tr><th scope="col">Vendor Name</th><th scope="col">{heading}</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.name}><td>{row.name}</td><td>{state(row.total, metric)}</td></tr>)}</tbody>
      </table>
    </div>
  </div>
}

export function Distribution({ data }: { data: Summary }) {
  const [metric, setMetric] = useState<Metric>('recycled')
  const [vendor, setVendor] = useState('')
  const [material, setMaterial] = useState<number | null>(null)
  const [details, setDetails] = useState<Summary['materialGroups'][number] | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    if (details && !dialog.current?.open) dialog.current?.showModal()
  }, [details])
  const groups = data.materialGroups ?? []
  const selectedGroup = material == null ? undefined : groups[material]
  const allVendors = selectedGroup ? [...selectedGroup.vendors].sort(byQuantity(metric)) : data.top[metric]
  const vendors = allVendors.slice(0, 10)
  const activeVendor = allVendors.find(row => row.name === vendor)
  if (activeVendor && !vendors.includes(activeVendor)) vendors.splice(9, 1, activeVendor)
  const materials = groups.flatMap((group, index) => {
    const match = vendor ? group.vendors.find(row => row.name === vendor) : group
    return match ? [{ name: group.name, total: match.total, index, count: vendor ? 1 : group.vendors.length }] : []
  }).sort(byQuantity(metric))
  const displayed = materials.slice(0, 10)
  const activeMaterial = materials.find(row => row.index === material)
  if (activeMaterial && !displayed.includes(activeMaterial)) displayed.splice(9, 1, activeMaterial)
  const groupName = (name: string) => name || 'Unspecified'
  const quantity = (pair: Pair) => <span>{label[metric]} <strong>{state(pair, metric)}</strong></span>
  const quantityOptions = [{ value: 'plastic', label: 'Plastic' }, { value: 'recycled', label: 'Recycled' }] as const
  function selectMetric(value: Metric) {
    setMetric(value)
    if (!selectedGroup && !data.top[value].some(row => row.name === vendor)) setVendor('')
  }
  function selectMaterial(next: number | null) {
    setMaterial(next)
    if (next == null && !data.top[metric].some(row => row.name === vendor)) setVendor('')
  }
  return <div className="distribution linked-distribution">
    <section className="panel">
      <div className="panel-header"><div><h2><Building2 />Top Vendors</h2><p>{selectedGroup ? `${allVendors.length} vendors in ${groupName(selectedGroup.name)}` : `Top ${vendors.length} suppliers by ${label[metric].toLowerCase()} MT`}</p></div>
        <Switch name="Vendor quantity" options={[...quantityOptions]} value={metric} onChange={selectMetric} />
      </div>
      <div className="linked-select">Vendor<Dropdown label="Vendor" value={vendor} onChange={setVendor} limitVisible
        options={[{ value: '', label: 'All vendors' }, ...allVendors.map(row => ({ value: row.name, label: row.name }))]} /></div>
      <div className="linked-totals" aria-live="polite">{activeVendor && quantity(activeVendor.total)}</div>
      {vendors.length ? <Chart name="Ranked suppliers" height={275} option={horizontal(vendors.map(row => row.name), vendors.map(row => row.total), [metric], vendors.findIndex(row => row.name === vendor))}
        onSelect={index => { const row = vendors[index]; if (row) setVendor(row.name === vendor ? '' : row.name) }} />
        : <p className="linked-empty">No vendors in this period.</p>}
      <ChartValues view={metric} rows={allVendors.map(row => ({ name: row.name, pair: row.total }))} />
    </section>
    <section className="panel">
      <div className="panel-header"><div><h2><Layers3 />Material Group Description</h2><p>{vendor || label[metric] + ' quantities by material group'}</p></div>
      </div>
      <div className="linked-select">Material group<Dropdown label="Material group" value={material == null ? '' : String(material)} limitVisible
        onChange={value => selectMaterial(value === '' ? null : Number(value))}
        options={[{ value: '', label: 'All material groups' }, ...materials.map(row => ({ value: String(row.index), label: groupName(row.name) }))]} /></div>
      <div className="linked-totals" aria-live="polite">{activeMaterial && <>{quantity(activeMaterial.total)}<span>Vendors <strong>{activeMaterial.count}</strong></span></>}</div>
      {displayed.length ? <Chart name="Material group quantities" height={275} option={horizontal(displayed.map(row => groupName(row.name)), displayed.map(row => row.total), [metric], displayed.findIndex(row => row.index === material), displayed.map(row => row.count))}
          onSelect={index => {
            const row = displayed[index]
            if (!row) return
            setDetails(groups[row.index])
          }} />
        : <p className="linked-empty">No material group details in this period.</p>}
      <dialog ref={dialog} className="material-dialog group-vendors-dialog" aria-labelledby="group-vendors-heading" data-export-hide
        onClose={() => setDetails(null)} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
        {details && <GroupVendors name={groupName(details.name)} vendors={details.vendors} metric={metric} onClose={() => dialog.current?.close()} />}
      </dialog>
    </section>
  </div>
}
