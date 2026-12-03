import { Award, Leaf, Recycle, Target } from 'lucide-react'
import { Area, Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format, monthLabel, type TargetMonth } from './model'

const attainment = (achieved: number, target: number) => target > 0 ? 100 * achieved / target : null
const percent = (value: number | null) => value == null ? '—' : format(value) + '%'
const metrics = [
  { key: 'target', title: 'target', legend: 'Target (MT)', icon: Target, color: '#1566d6' },
  { key: 'achieved', title: 'achieved', legend: 'Achieved (MT)', icon: Leaf, color: '#008e6a' },
  { key: 'rate', title: 'attainment', legend: 'Attainment Rate (%)', icon: Award, color: '#159c41' },
] as const

export function Targets({ rows, periodLabel, fullYear }: { rows: TargetMonth[]; periodLabel: string; fullYear: boolean }) {
  const chart = rows.map(row => ({ ...row, rate: attainment(row.achieved, row.target) }))
  const target = rows.reduce((total, month) => total + month.target, 0)
  const achieved = rows.reduce((total, month) => total + month.achieved, 0)
  const totals = { target: format(target) + ' MT', achieved: format(achieved) + ' MT', rate: percent(attainment(achieved, target)) }
  const rateMax = Math.ceil(Math.max(100, ...chart.map(month => month.rate ?? 0)) / 20) * 20
  return <section className="panel targets" aria-labelledby="pcr-targets">
    <div className="panel-header target-header">
      <span className="target-recycle"><Recycle aria-hidden="true" /></span>
      <div><h2 id="pcr-targets">PCR Target vs Achieved</h2><p>{periodLabel} · Monthly PCR consumption (MT)</p></div>
    </div>
    <div className="target-summary">
      {metrics.map(({ key, title, icon: Icon, color }) => <div className={`target-kpi target-${key}`} key={key}>
        <span className="target-kpi-icon"><Icon aria-hidden="true" /></span>
        <dl className="target-kpi-copy"><dt>{fullYear ? 'FY' : 'Period'} {title}</dt><dd>{totals[key]}</dd></dl>
        {chart.length > 1 && <div className="target-sparkline" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart} accessibilityLayer={false} margin={{ top: 5, right: 3, bottom: 5, left: 3 }}>
              <YAxis hide domain={['dataMin', 'dataMax']} />
              <Line dataKey={key} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>}
      </div>)}
    </div>
    <div className="target-plot">
    <div className="target-chart-scroll" role="region" aria-label="Monthly PCR targets and consumption" tabIndex={0}>
      <div className="monthly-chart target-chart" style={{ minWidth: Math.max(280, rows.length * 42 + 128) }}>
        <ResponsiveContainer width="100%" height="100%" debounce={30}>
          <ComposedChart data={chart} margin={{ top: 18, right: 5, bottom: 6, left: 8 }} barGap={3}>
            <defs>
              <linearGradient id="pcr-target-bar" x2="0" y2="1"><stop stopColor="#2479e6" /><stop offset="1" stopColor="#10489a" /></linearGradient>
              <linearGradient id="pcr-achieved-bar" x2="0" y2="1"><stop stopColor="#0fb389" /><stop offset="1" stopColor="#05775a" /></linearGradient>
              <linearGradient id="pcr-rate-fill" x2="0" y2="1"><stop stopColor="#52d782" stopOpacity={0.22} /><stop offset="1" stopColor="#52d782" stopOpacity={0} /></linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#dce5ef" strokeDasharray="4 4" />
            <XAxis dataKey="month" tickFormatter={month => monthLabel(month, false)} tick={{ fontSize: 12, fill: '#4b596e' }} axisLine={{ stroke: '#b8c6d8' }} tickLine={false} tickMargin={9} />
            <YAxis yAxisId="quantity" tickFormatter={format} tick={{ fontSize: 12, fill: '#4b596e' }} width={76} axisLine={false} tickLine={false}
              label={{ value: 'PCR Consumption (MT)', angle: -90, position: 'insideLeft', offset: 10, fill: '#4b596e' }} />
            <YAxis yAxisId="rate" orientation="right" domain={[0, rateMax]} ticks={Array.from({ length: rateMax / 20 + 1 }, (_, i) => i * 20)}
              tickFormatter={value => value + '%'} tick={{ fontSize: 12, fill: '#4b596e' }} width={72} axisLine={false} tickLine={false}
              label={{ value: 'Attainment Rate', angle: 90, position: 'insideRight', offset: 9, fill: '#4b596e' }} />
            <ReferenceLine yAxisId="rate" y={100} stroke="#159c41" strokeOpacity={0.35} strokeDasharray="5 4" />
            <Tooltip cursor={{ fill: '#e8eff8', opacity: 0.45 }} content={({ active, payload }) => {
              const month = payload?.[0]?.payload as (typeof chart)[number] | undefined
              if (!active || !month) return null
              return <div className="rechart-tooltip">
                <strong>{monthLabel(month.month)} · {percent(month.rate)} achieved</strong>
                <div>Target · {format(month.target)} MT</div>
                <div>Achieved · {format(month.achieved)} MT</div>
                <div>Category I · {format(month.categoryI)} MT</div>
                <div>Category II · {format(month.categoryII)} MT</div>
                <div>Category III · {format(month.categoryIII)} MT</div>
              </div>
            }} />
            <Area yAxisId="rate" dataKey="rate" stroke="none" fill="url(#pcr-rate-fill)" isAnimationActive={false} />
            <Bar yAxisId="quantity" dataKey="target" name="Target" fill="url(#pcr-target-bar)" maxBarSize={36} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar yAxisId="quantity" dataKey="achieved" name="Achieved" fill="url(#pcr-achieved-bar)" maxBarSize={36} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Line yAxisId="rate" dataKey="rate" stroke={metrics[2].color} strokeWidth={2.3} dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
    <div className="target-legend"><ul aria-label="Chart legend">
      {metrics.map(({ key, color, legend }) => <li key={key}><i className={`target-legend-${key}`} style={{ color }} />{legend}</li>)}
    </ul></div>
    </div>
  </section>
}
