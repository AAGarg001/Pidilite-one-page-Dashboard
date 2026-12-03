import { useEffect, useRef } from 'react'
import { init, use, type EChartsCoreOption } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, VisualMapComponent, MarkPointComponent, AriaComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useChartReveal } from './chartReveal'

use([BarChart, HeatmapChart, LineChart, GridComponent, TooltipComponent, VisualMapComponent, MarkPointComponent, AriaComponent, CanvasRenderer])
export type ChartOption = EChartsCoreOption
export function Chart({ option, name, height, onSelect }: { option: ChartOption; name: string; height: number; onSelect?: (index: number) => void }) {
  const element = useRef<HTMLDivElement>(null)
  const chart = useRef<ReturnType<typeof init> | null>(null)
  const { ready, animate } = useChartReveal(element)
  useEffect(() => {
    if (!ready || !element.current) return
    const instance = init(element.current)
    chart.current = instance
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(element.current)
    return () => { observer.disconnect(); instance.dispose(); chart.current = null }
  }, [ready])
  useEffect(() => {
    chart.current?.setOption({
      textStyle: { fontFamily: 'system-ui, sans-serif', color: '#516178' },
      animation: animate, animationDuration: 850, animationDurationUpdate: 480,
      ...option,
    }, { replaceMerge: ['series', 'xAxis', 'yAxis', 'grid', 'visualMap'] })
  }, [option, animate, ready])
  useEffect(() => {
    const instance = chart.current
    if (!instance || !onSelect) return
    const select = ({ dataIndex }: { dataIndex: number }) => onSelect(dataIndex)
    instance.on('click', 'series.bar', select)
    return () => { instance.off('click', select) }
  }, [onSelect, ready])
  return <div ref={element} role="img" aria-label={name} style={{ width: '100%', height, overflow: 'hidden' }} />
}
