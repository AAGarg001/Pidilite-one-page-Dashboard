import logo from './assets/pidilite-logo.png'
import './footprint-skeleton.css'

export function FootprintSkeleton() {
  return (
    <main className="fp footprint-skeleton">
      <div className="fp-banner"><h1>Packaging Footprint Dashboard</h1></div>
      <div className="footprint-skeleton__filters" role="status">
        <img src={logo} alt="" />
        <span>Loading dashboard</span>
        <div className="footprint-skeleton__fields" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => <i key={index} />)}
        </div>
      </div>
      <div className="footprint-skeleton__cards" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div className="footprint-skeleton__card" key={index}>
            <i /><i /><i />
          </div>
        ))}
      </div>
      <div className="footprint-skeleton__composition" aria-hidden="true">
        <i />
        <div>{Array.from({ length: 4 }, (_, index) => <i key={index} />)}</div>
      </div>
      <div className="section-skeleton-grid">
        <SectionSkeleton label="Loading business category comparison" />
        <SectionSkeleton label="Loading year-over-year footprint" />
      </div>
      <SectionSkeleton label="Loading statewise footprint" />
    </main>
  )
}

export function SectionSkeleton({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div className={compact ? "section-skeleton section-skeleton--compact" : "section-skeleton"} role="status" aria-label={label}>
      <i aria-hidden="true" />
      {!compact && <div aria-hidden="true"><i /><i /><i /></div>}
    </div>
  )
}

export function ProcurementSkeleton() {
  return (
    <>
      <SectionSkeleton label="Loading procurement composition" />
      <SectionSkeleton label="Loading PCR target and achievement" />
      <SectionSkeleton label="Loading procurement trend" />
      <SectionSkeleton label="Loading procurement distribution" />
    </>
  )
}
