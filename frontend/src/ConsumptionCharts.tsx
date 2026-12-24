import { Chart } from './Chart'

export type FootprintAmount = { name: string; fp: number }
export type FootprintPart = { label: string; color: string; values: number[] }

const tonnes = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
export const amount = (value: number) => tonnes.format(value)
const label = { color: '#516178', fontSize: 11 }
const gridLine = { lineStyle: { type: 'dashed', color: '#dce6f0' } }
const valueAxis = {
  type: 'value', splitNumber: 4, splitLine: gridLine,
  axisLabel: { ...label, formatter: (value: number) => compact.format(value) },
}
const footprintTooltip = {
  trigger: 'axis', confine: true, renderMode: 'richText',
  valueFormatter: (value: number) => amount(value) + ' t',
}

type PlotProps = { rows: FootprintAmount[]; title: string; onSelect: (name: string) => void }
type TooltipDatum = { dataIndex: number }

const htmlTooltip = {
  renderMode: 'html',
  appendTo: 'body',
  className: 'consumption-chart-tooltip',
  padding: 0,
  borderWidth: 0,
  transitionDuration: 0,
}

export function tooltipCard(title: string, entries: { label: string; value: string; color?: string }[], total?: string, note?: string, headingDetail?: string) {
  const card = document.createElement('div')
  card.className = 'consumption-tooltip-card'
  card.setAttribute('role', 'status')
  const header = document.createElement('div')
  header.className = 'consumption-tooltip-header'
  const heading = document.createElement('strong')
  heading.textContent = title
  header.append(heading)
  if (total || headingDetail) {
    const value = document.createElement('b')
    value.textContent = headingDetail ?? 'Total ' + total
    header.append(value)
  }
  card.append(header)
  for (const entry of entries) {
    const row = document.createElement('div')
    row.className = 'consumption-tooltip-row'
    const marker = document.createElement('i')
    if (entry.color) marker.style.backgroundColor = entry.color
    const label = document.createElement('span')
    label.textContent = entry.label
    const value = document.createElement('b')
    value.textContent = entry.value
    row.append(marker, label, value)
    card.append(row)
  }
  if (note) {
    const footer = document.createElement('small')
    footer.className = 'consumption-tooltip-note'
    footer.textContent = note
    card.append(footer)
  }
  return card
}

export function FootprintDonut({ rows, title, onSelect, colors, height = 207, animation }: Omit<PlotProps, 'onSelect'> & {
  onSelect?: PlotProps['onSelect']; colors: string[]; height?: number; animation?: boolean
}) {
  const slices = rows.map((row, index) => ({ ...row, color: colors[index] })).filter(row => row.fp > 0)
  const total = slices.reduce((sum, row) => sum + row.fp, 0)
  if (!slices.length) return <p role="status">No positive footprint to chart.</p>
  return <Chart name={title} height={height} selectSeries="series.pie"
    onSelect={onSelect ? index => onSelect(slices[index].name) : undefined} option={{
    ...(animation === false ? { animation: false } : {}),
    tooltip: { ...htmlTooltip, trigger: 'item', confine: true,
      formatter: ({ dataIndex }: TooltipDatum) => {
        const slice = slices[dataIndex]
        return tooltipCard(slice.name, [{ label: 'Footprint', value: amount(slice.fp) + ' t', color: slice.color }],
          undefined, (100 * slice.fp / total).toFixed(1) + '% of total footprint')
      } },
    series: [{ type: 'pie', radius: ['62%', '88%'], center: ['50%', '50%'], label: { show: false },
      animationType: 'expansion', animationDuration: 1350, animationEasing: 'cubicInOut',
      animationDurationUpdate: 750, animationEasingUpdate: 'cubicInOut',
      itemStyle: { borderColor: '#f0f5fd', borderWidth: 3, borderRadius: 5 },
      data: slices.map(row => ({ name: row.name, value: row.fp, itemStyle: { color: row.color } })) }],
  }} />
}

export function FootprintBars({ rows, title, onSelect, parts, materialMode, totalFor, height, eager }: Omit<PlotProps, 'onSelect'> & {
  onSelect?: PlotProps['onSelect']; parts: FootprintPart[]; materialMode?: 'stacked' | 'grouped'; height?: number; totalFor?: (name: string) => number
  eager?: boolean
}) {
  if (!rows.length) return <p role="status">No footprint records for this selection.</p>
  const categories = { type: 'category', inverse: true, data: rows.map(row => row.name), axisTick: { show: false },
    axisLabel: { ...label, width: 98, overflow: 'truncate' }, axisLine: { show: false } }
  const footprint = { ...valueAxis, name: materialMode ? 'Footprint (t)' : 't', nameGap: materialMode ? 32 : 6,
    nameLocation: materialMode ? 'middle' : 'end', nameTextStyle: label }
  const grouped = materialMode === 'grouped'
  const stackEnds = rows.map((_, index) => {
    const values = parts.map(part => part.values[index])
    const sign = values.some(value => value > 0) ? 1 : values.some(value => value < 0) ? -1 : 0
    const end = values.reduce((last, value, i) => Math.sign(value) === sign ? i : last, -1)
    return { end, total: values.reduce((sum, value) => sum + value, 0) }
  })
  const totalLabel = { show: true, color: '#213b60', fontSize: 11, distance: 6 }
  return <Chart name={title} height={height ?? Math.max(175, rows.length * 32 + 48)} eager={eager}
    onSelect={onSelect ? index => onSelect(rows[index].name) : undefined} option={{
    grid: materialMode ? { left: 103, right: 79, top: 10, bottom: 57 } : { left: 108, right: 75, top: 7, bottom: 31 },
    tooltip: totalFor ? { ...htmlTooltip, trigger: 'axis',
      formatter: (items: TooltipDatum[]) => {
        const index = items[0]?.dataIndex
        if (index === undefined) return ''
        const name = rows[index].name
        return tooltipCard(name, parts.map(part => ({ label: part.label, color: part.color, value: amount(part.values[index]) + ' t' })),
          amount(totalFor(name)) + ' t')
      } } : footprintTooltip,
    xAxis: footprint,
    yAxis: categories,
    series: parts.map((part, partIndex) => ({
      name: part.label, type: 'bar', stack: grouped ? '' : 'footprint',
      barMaxWidth: grouped ? 9 : 19, itemStyle: { color: part.color },
      data: part.values.map((value, index) => {
        const { end, total } = stackEnds[index]
        if (grouped ? value === 0 : end !== partIndex) return value
        return { value, label: { ...totalLabel, position: value < 0 ? 'left' : 'right', formatter: amount(grouped ? value : total) } }
      }),
    })),
  }} />
}

export function FootprintShare({ rows, title, onSelect, cumulative = false, total, totalFor }: PlotProps & {
  cumulative?: boolean; total: number; totalFor?: (name: string) => number
}) {
  if (!rows.length) return <p role="status">No footprint records for this selection.</p>
  let running = 0
  const shares = rows.map(row => {
    running += row.fp
    return total ? (cumulative ? running : row.fp) * 100 / total : 0
  })
  const percentAxis = { ...valueAxis, name: '%', axisLabel: { ...label, formatter: '{value}%' } }
  return <Chart name={title} height={288} selectSeries="series" onSelect={index => onSelect(rows[index].name)} option={{
    grid: { top: 25, left: cumulative ? 47 : 50, right: cumulative ? 19 : 49, bottom: 56 },
    tooltip: totalFor ? { ...htmlTooltip, trigger: 'axis',
      formatter: (items: TooltipDatum[]) => {
        const index = items[0]?.dataIndex
        if (index === undefined) return ''
        const name = rows[index].name
        return tooltipCard(name, [{ label: 'Cumulative share', color: '#e5ae00', value: amount(shares[index]) + '%' }],
          amount(totalFor(name)) + ' t')
      } } : footprintTooltip,
    xAxis: { type: 'category', data: rows.map(row => row.name), axisTick: { show: false },
      axisLabel: { ...label, rotate: cumulative ? 27 : 22, width: 64, overflow: 'truncate', hideOverlap: true } },
    yAxis: cumulative ? percentAxis : [{ ...valueAxis, name: 'Footprint (t)' },
      { ...percentAxis, splitLine: { show: false } }],
    series: [
      ...(!cumulative ? [{ name: 'Footprint', type: 'bar', barMaxWidth: 38,
        animationDuration: 780, animationDelay: (index: number) => index * 38, animationEasing: 'cubicOut',
        itemStyle: { color: '#02438f', borderRadius: [5, 5, 0, 0] }, data: rows.map(row => row.fp) }] : []),
      { name: cumulative ? 'Cumulative share' : 'Share of BOM footprint', type: 'line',
        animationDuration: 1550, animationDelay: cumulative ? 0 : 160, animationEasing: 'cubicInOut',
        animationDurationUpdate: 700, animationEasingUpdate: 'cubicInOut',
        yAxisIndex: cumulative ? 0 : 1, smooth: .2, symbol: 'circle', symbolSize: 8, showSymbol: true,
        itemStyle: { color: '#e5ae00', borderColor: '#714f00', borderWidth: 1.1 },
        lineStyle: { color: '#c18a00', width: 3 },
        areaStyle: cumulative ? { color: '#fff0ab', opacity: .6 } : undefined,
        tooltip: { valueFormatter: (value: number) => amount(value) + '%' }, data: shares },
    ],
  }} />
}
