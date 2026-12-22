import { useQuery } from '@tanstack/react-query'
import { Gavel, TriangleAlert } from 'lucide-react'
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
  return <section className="fp-card fp-epr" aria-labelledby="fp-epr-title">
    <div className="fp-epr-heading">
      <span className="fp-epr-icon"><Gavel aria-hidden="true"/></span>
      <div><h2 id="fp-epr-title">EPR Fees Cost</h2>
        {matches&&calculation?.year&&<small>{calculation.year} · Amounts in lakh</small>}
      </div>
    </div>
    {query.isPending?<p role="status">Loading EPR fees…</p>:query.isError?<p role="alert">EPR fees unavailable. <button type="button" onClick={()=>query.refetch()}>Retry</button></p>:
      matches&&calculation?<>
        <dl className="fp-epr-categories">{calculation.categories.map(category=><div key={category.name}>
          <dt>{category.name}</dt><dd>{feeText(category.feesLacs)}</dd>
        </div>)}</dl>
        <div className="fp-epr-total"><TriangleAlert aria-hidden="true"/>
          <div><h3>Annual Fees Cost</h3><strong>{feeText(calculation.totalFeesLacs)}</strong></div>
        </div>
      </>:<p role="status">EPR fees unavailable for this financial year.</p>}
  </section>
}
