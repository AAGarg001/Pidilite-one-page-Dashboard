import { useQuery } from '@tanstack/react-query'
import { Boxes, Gavel, Layers, Package, Recycle } from 'lucide-react'
import { api } from './model'
import './epr-fees.css'

export type CalculationFees = {
  year: string | null
  mis?: { headers: string[]; rows: { name: string; consumption?: number | null; values: (number | null)[] }[] } | null
  totalFeesLacs: number | null
  categories: { name: string; ecPerMt: number | null; feesLacs: number | null }[]
}

const fees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function useEprFees() {
  return useQuery({ queryKey: ['packaging-calculation'], queryFn: ({ signal }) => api<CalculationFees>('packaging-calculation', signal) })
}

const feeText = (value: number | null) => value == null ? 'Unavailable' : fees.format(value)

export function EprSummary({query,year}:{query:ReturnType<typeof useEprFees>;year?:string}) {
  const calculation=query.data
  const feeYear = calculation?.year?.match(/\d{4}/)?.[0]
  const matches = Boolean(feeYear && feeYear === year?.match(/\d{4}/)?.[0])
  const plastic = calculation?.totalFeesLacs ?? null
  const paper = 0
  const nonFerrous = 0
  const metrics = [
    { label: 'Total Packaging Fees Cost', value: plastic == null ? null : plastic + paper + nonFerrous, icon: Package },
    { label: 'Plastic Fees Cost', value: plastic, icon: Recycle },
    { label: 'Paper Metal Glass Fees Cost', value: paper, icon: Layers },
    { label: 'Non-Ferrous Fees Cost', value: nonFerrous, icon: Boxes },
  ]
  return <section className="fp-card fp-epr" aria-labelledby="fp-epr-title">
    <div className="fp-epr-heading">
      <span className="fp-epr-icon"><Gavel aria-hidden="true"/></span>
      <div><h2 id="fp-epr-title">EPR Fees Cost</h2>
        {matches&&calculation?.year&&<small>{calculation.year} · Amounts in lakh</small>}
      </div>
    </div>
    {query.isPending?<p role="status">Loading EPR fees…</p>:query.isError?<p role="alert">EPR fees unavailable. <button type="button" onClick={()=>query.refetch()}>Retry</button></p>:
      matches ? <dl className="fp-epr-kpis">{metrics.map(({ label, value, icon: Icon }) => <div key={label}>
        <dt><Icon aria-hidden="true"/>{label}</dt><dd>{feeText(value)}</dd>
      </div>)}</dl> : <p role="status">EPR fees unavailable for this financial year.</p>}
  </section>
}
