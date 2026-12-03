export type Metric = 'plastic' | 'recycled'
export type View = Metric | 'both'
export type Pair = { records: boolean; plastic: string | null; recycled: string | null }
export type Series = { values: Pair[]; total: Pair }
export type Row = Series & { name: string; children?: Row[] }
export type QuantityRow = { name: string; total: Pair }
export type TargetMonth = {
  month: string
  target: number
  achieved: number
  categoryI: number
  categoryII: number
  categoryIII: number
}
export type Summary = Series & {
  months: string[]
  categories: { name: string; total: Pair }[]
  other: { name: string; total: Pair }[]
  top: Record<Metric, Row[]>
  materialGroups: (QuantityRow & { vendors: QuantityRow[] })[]
  targets?: TargetMonth[]
  metadata: { filename: string; source: string; importedAt: string; minDate: string; maxDate: string; recycledHeader?: string; audit: Record<string, number | Record<string, number>> }
}
export const metrics: Metric[] = ['plastic', 'recycled']
export const label = { plastic: 'Plastic', recycled: 'Recycled', both: 'Both' }
export const colors = { plastic: '#275cc5', recycled: '#087f76' }
export const selectedMetrics = (view: View) => view === 'both' ? metrics : [view]
export const fyLabel = (fy: number) => `FY ${fy}–${String(fy + 1).slice(-2)}`
export const monthLabel = (month: string, year = true) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(month + '-01T00:00:00Z'))
export function format(value: string | number) {
  const number = Number(value)
  if (number !== 0 && Math.abs(number) < 0.005) return number.toPrecision(3)
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(number)
}
export const state = (pair: Pair, metric: Metric) =>
  pair[metric] != null ? format(pair[metric]) + ' MT' : pair.records ? 'No valid quantity' : 'No records'
export async function api<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, { signal })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Dashboard API returned an unexpected response (HTTP ${response.status}).`)
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Could not load data')
  return result
}
