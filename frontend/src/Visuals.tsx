import { Switch, views } from './components/ui/switch'
import { MonthlyChart } from './RechartsViews'
import { useState } from 'react'
import { ChartNoAxesColumnIncreasing, Building2 } from 'lucide-react'
import { Chart, type ChartOption } from './Chart'
import { Button } from './components/ui/button'
import { type Metric, type Pair, type Summary, type View, colors, format, label, monthLabel, selectedMetrics, state } from './model'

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
    <div className="panel-header"><div><h2><ChartNoAxesColumnIncreasing />Monthly Procurement Trend</h2><p>April to March &middot; Metric tonnes</p></div>
      <div className="controls"><Switch name="Trend quantity" options={viewOptions} value={view} onChange={value => { setView(value); setSplit(false) }} />
        <Switch name="Trend chart style" options={[{ value: 'bars', label: 'Bars' }, { value: 'line', label: 'Line' }]} value={style} onChange={setStyle} />
        <Button aria-pressed={split} onClick={() => { setView('both'); setSplit(!split) }}>Separate scales</Button></div></div>
    <div className="legend">{measures.map(metric => <span key={metric}><i style={{ background: style === 'line' ? (metric === 'plastic' ? '#5279ef' : '#00677e') : colors[metric] }} />{label[metric]} quantity</span>)}</div>
    {split ? <div className="split">{measures.map(metric => <div key={metric}><h3>{label[metric]} (MT)</h3><MonthlyChart months={data.months} values={data.values} measures={[metric]} kind={style} featured height={240} name={label[metric] + ' monthly trend'} /></div>)}</div>
      : <MonthlyChart months={data.months} values={data.values} measures={measures} kind={style} featured height={330} name="Monthly procurement trend, April through March" />}
    <ChartValues view={view} rows={data.months.map((month, i) => ({ name: monthLabel(month, false), pair: data.values[i] }))} />
  </section>
}
function horizontal(names: string[], pairs: Pair[], measures: Metric[], details?: string[]): ChartOption {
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
        return tooltipRows(names[index], pairs[index], measures) + (details?.[index] || '')
      } },
    series: bars(pairs, measures, false, true).map(series => ({ ...series, barMaxWidth: 17,
      itemStyle: { color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [
        { offset: 0, color: series.itemStyle.color }, { offset: 1, color: series.name === 'Plastic' ? '#3489e7' : '#21b3a3' },
      ] }, borderRadius: [0, 5, 5, 0] },
      label: { show: true, position: 'right', color: '#384963', fontSize: 11, fontWeight: 650,
        formatter: ({ value }: { value: number | null }) => value == null ? '' : format(value) },
    })),
  }
}
function TopVendors({ data }: { data: Summary }) {
  const [metric, setMetric] = useState<Metric>('recycled')
  const vendors = data.top[metric]
  return <section className="panel"><div className="panel-header"><div><h2><Building2 />Top Vendors</h2><p>Top {vendors.length} suppliers by {label[metric].toLowerCase()} MT</p></div>
    <Switch name="Vendor quantity" options={[{ value: 'plastic', label: 'Plastic' }, { value: 'recycled', label: 'Recycled' }]} value={metric} onChange={setMetric} /></div>
    <Chart name="Ranked suppliers" height={275} option={horizontal(vendors.map(row => row.name), vendors.map(row => row.total), [metric])} />
    <ChartValues view={metric} rows={vendors.map(row => ({ name: row.name, pair: row.total }))} />
  </section>
}
export function Distribution({ data }: { data: Summary }) {
  return <TopVendors data={data} />
}
