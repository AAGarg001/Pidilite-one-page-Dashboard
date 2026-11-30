import { Switch, views } from './components/ui/switch'
import { useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useChartReveal } from './chartReveal'
import { ChartPie } from 'lucide-react'
import { colors, format, label, monthLabel, state, type View, type Metric, type Pair, type Summary } from './model'

export function MonthlyChart({ months, values, measures, name, kind = 'bars', height = 270, featured = false, onBarSelect }: {
  months: string[]; values: Pair[]; measures: Metric[]; name: string; kind?: 'bars' | 'line'; height?: number; featured?: boolean
  onBarSelect?: (month: string, metric: Metric) => void
}) {
  const chart = useRef<HTMLDivElement>(null)
  const { ready, animate } = useChartReveal(chart)
  const data = months.map((month, index) => {
    const pair = values[index]
    return { month: monthLabel(month, false), pair,
      plastic: pair.plastic == null ? null : Number(pair.plastic),
      recycled: pair.recycled == null ? null : Number(pair.recycled) }
  })
  const featuredLine = featured && kind === 'line'
  const lineColors = featuredLine ? { plastic: '#5279ef', recycled: '#00677e' } : colors
  const Container = kind === 'bars' ? BarChart : LineChart
  return <div role={onBarSelect ? "group" : "img"} aria-label={name} className={featuredLine ? "monthly-chart featured-line" : "monthly-chart"} ref={chart} style={{ height }}>
    {ready && <ResponsiveContainer width="100%" height="100%" debounce={30}>
      <Container data={data} margin={{ top: 14, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={featuredLine} horizontal={!featuredLine} stroke={featuredLine ? "#dbe6fa" : "#e8edf4"} />
        <XAxis dataKey="month" axisLine={false} tickLine={false} tickMargin={9} tick={{ fontSize: featuredLine ? 12 : 11, fill: '#52637a' }} />
        <YAxis yAxisId="main" width={48} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#52637a' }} tickFormatter={format} />
        <Tooltip filterNull={false} cursor={kind === 'line' ? { stroke: '#9db3d9', strokeDasharray: '4 4' } : { fill: '#eef3fa' }} content={({ active, payload }) => {
          const point = payload?.[0]?.payload as (typeof data)[number] | undefined
          return active && point ? <div className="rechart-tooltip"><strong>{point.month}</strong>{measures.map(metric => <div key={metric}>{label[metric]} · {state(point.pair, metric)}</div>)}</div> : null
        }} />
        {measures.map(metric => kind === 'bars'
          ? <Bar yAxisId="main" key={metric} dataKey={metric} fill={colors[metric]} radius={[5, 5, 0, 0]} maxBarSize={35}
              shape={onBarSelect ? ({ x, y, width, height, value, index }) => {
                if (value == null || ![x, y, width, height].every(Number.isFinite)) return <g />
                const select = () => onBarSelect(months[index], metric)
                const barHeight = Math.abs(height)
                return <rect x={x} y={Math.min(y, y + height) - Math.max(0, 4 - barHeight) / 2} width={width}
                  height={Math.max(barHeight, 4)} rx={3} fill={colors[metric]} className="procurement-bar"
                  role="button" tabIndex={0} aria-label={data[index].month + ' ' + label[metric] + ', ' + state(values[index], metric)}
                  onClick={select} onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select() }
                  }} />
              } : undefined} isAnimationActive={animate} animationDuration={900} />
          : <Line yAxisId="main" type="monotone" key={metric} dataKey={metric} stroke={lineColors[metric]}
              strokeWidth={featuredLine ? 3.6 : 3.3}
              dot={{ r: featuredLine ? 5.5 : 4.5, fill: featuredLine ? lineColors[metric] : '#fff', stroke: featuredLine ? '#fff' : lineColors[metric], strokeWidth: 2 }}
              activeDot={{ r: 7, stroke: '#fff', strokeWidth: 2 }}
              isAnimationActive={animate} animationDuration={featuredLine ? 1450 : 900} animationEasing="ease-in-out" />)}
      </Container>
    </ResponsiveContainer>}
  </div>
}
function CompositionMetric({ data, metric }: { data: Summary; metric: Metric }) {
  const chart = useRef<HTMLDivElement>(null)
  const { ready, animate } = useChartReveal(chart)
  const palette = metric === 'plastic' ? ['#4264df', '#dd7752', '#21a695', '#8463bd'] : ['#127d68', '#de8e39', '#5076d5', '#ad65a3']
  const parts = data.categories.map((row, i) => ({ name: row.name, pair: row.total, value: Number(row.total[metric]), color: palette[i] }))
  const total = Number(data.total[metric])
  const renderPie = total > 0 && parts.every(part => part.value >= 0)
  return <div className={"composition-card " + metric}><h3>{label[metric]} Quantity</h3><div className="composition-body">
      {renderPie && <div className="donut" ref={chart} role="img" aria-label={label[metric] + ' category composition'}>
        {ready && <ResponsiveContainer width="100%" height="100%">
          <PieChart><Pie data={parts.filter(part => part.value > 0)} dataKey="value" innerRadius="69%" outerRadius="91%" paddingAngle={2} cornerRadius={5} stroke="none" isAnimationActive={animate} animationDuration={1400} animationEasing="ease-in-out">
            {parts.filter(part => part.value > 0).map(part => <Cell key={part.name} fill={part.color} />)}
          </Pie><Tooltip cursor={false} wrapperStyle={{ zIndex: 2 }} content={({ active, payload }) => {
            const part = payload?.[0]?.payload as (typeof parts)[number] | undefined
            return active && part ? <div className="rechart-tooltip composition-tooltip" role="status">
              <strong>{part.name}</strong>
              <div className="trend-tooltip-row"><i style={{ background: part.color }} /><span>{label[metric]}</span><b>{state(part.pair, metric)}</b></div>
              <div className="composition-tooltip-share">{(part.value / total * 100).toFixed(1)}% of {label[metric].toLowerCase()} total</div>
            </div> : null
          }} /></PieChart>
        </ResponsiveContainer>}
        <span className="donut-total"><strong>{format(total)}</strong><small>{label[metric]} MT</small></span>
      </div>}
      <ul className="composition-items">{parts.map(part => <li key={part.name}>
        <i style={{ background: part.color }} /><span>{part.name}</span><strong>{state(part.pair, metric)}</strong>
        {renderPie && <small className="composition-share" style={{ color: part.color }}>{part.pair[metric] == null ? '-' : (part.value / total * 100).toFixed(1) + '%'}</small>}
      </li>)}</ul>
    </div></div>
}
export function Composition({ data }: { data: Summary }) {
  const [view, setView] = useState<View>('both')
  return <section className="panel composition" id="overview">
    <div className="panel-header"><div><h2><ChartPie />Category Composition</h2><p>Share of the selected quantity by EPR category</p></div>
    <Switch name="Composition quantity" options={[...views]} value={view} onChange={setView} /></div>
    <div className={view === 'both' ? 'composition-pair' : ''}>
      {view !== 'recycled' && <CompositionMetric key="plastic" data={data} metric="plastic" />}
      {view !== 'plastic' && <CompositionMetric key="recycled" data={data} metric="recycled" />}
    </div>
  </section>
}
