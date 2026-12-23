import type { ReactNode } from 'react'
import { Chart } from './Chart'
import { amount, tooltipCard } from './ConsumptionCharts'

type Measure = 'footprint' | 'plastic' | 'recycled'
type Values = Partial<Record<Measure, number | null>>
type RecordRow = { name: string; category: string; values: Values }
const labels = { footprint: 'Footprint', plastic: 'Plastic', recycled: 'Recycled' }
const categoryColors = new Map([['Category I', '#02438f'], ['Category II', '#2197be'], ['Category III', '#d49d08']])
const color = (category: string) => categoryColors.get(category) ?? '#8799af'
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 })
const quantity = (value: number | null | undefined) => value == null ? '—' : amount(value) + ' MT'

export function PackagingRanking({ name, rows, categories, measures, select, empty, footprintTotal, renderHeader }: {
  name: string; rows: RecordRow[]; categories: string[]; measures: Measure[]; select: (name: string) => void; empty: ReactNode
  footprintTotal?: number
  renderHeader?: (totals: Values) => ReactNode
}) {
  const groups = new Map<string, { parts: Map<string, Values>; totals: Values }>()
  for (const row of rows) {
    if (!categories.includes(row.category)) continue
    const group = groups.get(row.name) ?? { parts: new Map<string, Values>(), totals: {} }
    const part = group.parts.get(row.category) ?? {}
    for (const measure of measures) {
      const value = row.values[measure]
      if (value == null) continue
      part[measure] = (part[measure] ?? 0) + value
      group.totals[measure] = (group.totals[measure] ?? 0) + value
    }
    group.parts.set(row.category, part)
    groups.set(row.name, group)
  }
  const rank = (totals: Values) => measures.map(measure => totals[measure]).find(value => value != null) ?? -Infinity
  const top = [...groups].filter(([, group]) => rank(group.totals) !== -Infinity)
    .sort(([a, x], [b, y]) => rank(y.totals) - rank(x.totals) || a.localeCompare(b)).slice(0, 10)
  const paired = measures.length > 1
  const chartTotals: Values = {}
  if (renderHeader) for (const [, group] of top) {
    for (const measure of measures) {
      const value = group.totals[measure]
      if (value != null) chartTotals[measure] = (chartTotals[measure] ?? 0) + value
    }
  }
  const stackOrder = [...categories].reverse()
  const stackEnds = measures.map(measure => top.map(([, group]) => {
    const value = (category: string) => group.parts.get(category)?.[measure]
    const positive = stackOrder.find(category => (value(category) ?? 0) > 0)
    const negative = stackOrder.find(category => (value(category) ?? 0) < 0)
    return { category: positive ?? negative ?? stackOrder.find(category => value(category) === 0),
      position: !positive && negative ? 'left' : 'right' }
  }))

  return <>
    {renderHeader?.(chartTotals)}
    <div className="packaging-chart-key">
      <ul className="consumption-legend packaging-chart-legend" aria-label="Category colors">
        {categories.map(category => <li key={category}><i style={{ background: color(category) }} />{category}</li>)}
      </ul>
      {paired && <ul className="consumption-legend packaging-chart-legend" aria-label="Procurement bar styles">
        <li><i className="packaging-solid" />Plastic</li><li><i className="packaging-striped" />Recycled</li>
      </ul>}
    </div>
    {top.length ? <Chart name={name} height={Math.max(165, top.length * 35 + 40)} onSelect={index => select(top[index][0])} option={{
      grid: { left: measures[0] === 'footprint' ? 42 : 116, right: 75, top: 8, bottom: 29 },
      tooltip: { trigger: 'axis', confine: true, renderMode: 'html', padding: 0, borderWidth: 0,
        formatter: (items: { dataIndex: number }[]) => {
          const row = top[items[0]?.dataIndex]
          if (!row) return ''
          const [title, group] = row
          const entries = categories.flatMap(category => measures.map(measure => ({
            label: paired ? category + ' · ' + labels[measure] : category,
            value: quantity(group.parts.get(category)?.[measure]), color: color(category),
          })))
          const totals = measures.map(measure => ({ label: 'Total ' + labels[measure], value: quantity(group.totals[measure]) }))
          const share = footprintTotal ? ' · ' + percent.format((group.totals.footprint ?? 0) / footprintTotal) : ''
          return tooltipCard(title + share, [...totals, ...entries])
        } },
      xAxis: { type: 'value', splitNumber: 4, axisLabel: { formatter: (value: number) => compact.format(value) },
        splitLine: { lineStyle: { type: 'dashed', color: '#dce6f0' } } },
      yAxis: { type: 'category', inverse: true, data: top.map(([title]) => title), axisTick: { show: false },
        axisLine: { show: false }, axisLabel: { width: 106, overflow: 'truncate', color: '#516178' } },
      series: measures.flatMap((measure, measureIndex) => categories.map(category => ({
        id: measure + ':' + category, name: labels[measure] + ' · ' + category, type: 'bar', stack: measure,
        barMaxWidth: paired ? 12 : 20,
        itemStyle: { color: color(category), ...(paired && measure === 'recycled' && {
          decal: { symbol: 'rect', color: 'rgba(255,255,255,.7)', dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: Math.PI / 4 },
        }) },
        data: top.map(([, group], index) => {
          const value = group.parts.get(category)?.[measure] ?? null
          const end = stackEnds[measureIndex][index]
          return end.category === category ? { value, label: {
            show: true, position: end.position, color: '#213b60', fontSize: 11, distance: 5,
            formatter: amount(group.totals[measure] ?? 0),
          } } : value
        }),
      }))),
    }} /> : empty}
  </>
}
