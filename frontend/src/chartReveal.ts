import { createContext, useContext, type RefObject } from 'react'
import { useInView, useReducedMotion } from 'motion/react'

export const ExportingDashboard = createContext(false)
export function useChartReveal(ref: RefObject<HTMLDivElement | null>, amount = 0.22) {
  const visible = useInView(ref, { once: true, amount })
  const reduced = useReducedMotion()
  const exporting = useContext(ExportingDashboard)
  return { ready: visible || !!reduced || exporting, animate: !reduced && !exporting }
}
