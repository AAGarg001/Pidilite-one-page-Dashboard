export function KpiNumber({ value, places }: { value: number; places?: number }) {
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: places ?? 0,
    maximumFractionDigits: places ?? 3,
  })
  return <span className="kpi-count">{formatted}</span>
}
