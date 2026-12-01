import { Target } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { colors, format, fyLabel, monthLabel, type TargetMonth } from './model'

const attainment = (achieved: number, target: number) => target > 0 ? format(100 * achieved / target) + '%' : '—'

export function Targets({ rows, fy }: { rows: TargetMonth[]; fy: number }) {
  const target = rows.reduce((total, month) => total + month.target, 0)
  const achieved = rows.reduce((total, month) => total + month.achieved, 0)
  return <section className="panel targets" aria-labelledby="pcr-targets">
    <div className="panel-header">
      <div><h2 id="pcr-targets"><Target />PCR Target vs Achieved</h2><p>{fyLabel(fy)} · Monthly PCR consumption (MT)</p></div>
      <div className="legend"><span><i style={{ background: colors.plastic }} />Target</span><span><i style={{ background: colors.recycled }} />Achieved</span></div>
    </div>
    <dl className="target-summary">
      <div><dt>FY target</dt><dd>{format(target)} MT</dd></div>
      <div><dt>FY achieved</dt><dd>{format(achieved)} MT</dd></div>
      <div><dt>FY attainment</dt><dd>{attainment(achieved, target)}</dd></div>
    </dl>
    <div className="target-chart-scroll" role="region" aria-label="Monthly PCR targets and consumption" tabIndex={0}>
      <div className="monthly-chart target-chart">
        <ResponsiveContainer width="100%" height="100%" debounce={30}>
          <BarChart data={rows} margin={{ top: 12, right: 16, bottom: 5, left: 2 }}>
            <CartesianGrid vertical={false} stroke="#e3ebf7" />
            <XAxis dataKey="month" tickFormatter={month => monthLabel(month, false)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={format} tick={{ fontSize: 11 }} width={48} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: '#eef3fa' }} content={({ active, payload }) => {
              const month = payload?.[0]?.payload as TargetMonth | undefined
              if (!active || !month) return null
              return <div className="rechart-tooltip">
                <strong>{monthLabel(month.month)} · {attainment(month.achieved, month.target)} achieved</strong>
                <div>Target · {format(month.target)} MT</div>
                <div>Achieved · {format(month.achieved)} MT</div>
                <div>Category I · {format(month.categoryI)} MT</div>
                <div>Category II · {format(month.categoryII)} MT</div>
                <div>Category III · {format(month.categoryIII)} MT</div>
              </div>
            }} />
            <Bar dataKey="target" name="Target" fill={colors.plastic} maxBarSize={32} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="achieved" name="Achieved" fill={colors.recycled} maxBarSize={32} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  </section>
}
