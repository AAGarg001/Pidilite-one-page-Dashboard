import { useEffect, useRef, useState } from 'react'
import { init, use, type EChartsCoreOption } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, VisualMapComponent, MarkPointComponent, AriaComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useChartReveal } from './chartReveal'

use([BarChart, HeatmapChart, LineChart, PieChart, GridComponent, TooltipComponent, VisualMapComponent, MarkPointComponent, AriaComponent, CanvasRenderer])
export type ChartOption = EChartsCoreOption
export function Chart({ option, name, height, onSelect, selectSeries = 'series.bar', revealAt, eager = false }: {
  revealAt?: number; option: ChartOption; name: string; height: number | '100%'; onSelect?: (index: number, seriesIndex: number) => void
  eager?: boolean
  selectSeries?: 'series' | 'series.bar' | 'series.pie'
}) {
  const element = useRef<HTMLDivElement>(null)
  const chart = useRef<ReturnType<typeof init> | null>(null)
  const reveal = useChartReveal(element, revealAt)
  const ready = eager || reveal.ready
  const animate = !eager && reveal.animate
  const [replay, setReplay] = useState(0)
  const lastReplay = useRef(0)
  useEffect(() => {
    if (!ready || !animate || !revealAt || !element.current) return
    // Re-arm only after a complete exit so small scrolls never restart the line.
    let outside = false
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) outside = true
        if (outside && entry.intersectionRatio >= revealAt) {
          outside = false
          setReplay(n => n + 1)
        }
      }
    }, { threshold: [0, revealAt] })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [ready, animate, revealAt])
  useEffect(() => {
    if (!ready || !element.current) return
    const instance = init(element.current)
    chart.current = instance
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(element.current)
    return () => { observer.disconnect(); instance.dispose(); chart.current = null }
  }, [ready])
  useEffect(() => {
    if (lastReplay.current !== replay) {
      chart.current?.clear()
      lastReplay.current = replay
    }
    chart.current?.setOption({
      textStyle: { fontFamily: 'Inter Variable, Inter, Arial, sans-serif', color: '#516178' },
      animation: animate, animationDuration: 850, animationDurationUpdate: 480,
      ...option,
    }, { replaceMerge: ['series', 'xAxis', 'yAxis', 'grid', 'visualMap'] })
  }, [option, animate, ready, replay])
  useEffect(() => {
    const instance = chart.current
    if (!instance || !onSelect) return
    const select = ({ dataIndex, seriesIndex = 0 }: { dataIndex: number; seriesIndex?: number }) => onSelect(dataIndex, seriesIndex)
    instance.on('click', selectSeries, select)
    return () => { instance.off('click', select) }
  }, [onSelect, ready, selectSeries])
  return <div ref={element} role="img" aria-label={name} style={{ width: '100%', height, overflow: 'hidden' }} />
}
