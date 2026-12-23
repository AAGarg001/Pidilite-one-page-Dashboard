import type { ReactNode } from 'react'
import { Tabs } from './components/ui/tabs'

export type FormulaView = 'input' | 'output'
const views = [{ value: 'input', title: 'Input' }, { value: 'output', title: 'Output' }] as const

export function FormulaViewTabs({ label, view, setView }: { label: string; view: FormulaView; setView: (view: FormulaView) => void }) {
  return <header className="formula-tabs">
    <Tabs tabs={views} value={view} onValueChange={setView} label={label}
      containerClassName="report-tabs" activeTabClassName="report-tab-active" />
  </header>
}

export function FormulaDetails({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="formula-details">{rows.map(([label, value], index) => <div key={index}>
    <dt>{label}</dt><dd>{value}</dd>
  </div>)}</dl>
}

export function FormulaColumn({ name, sheet, file }: { name?: string; sheet?: string; file: string }) {
  return <>{name && <><strong>{name}</strong>{sheet ? ' column · ' : ' · '}</>}{sheet && <>Sheet = {sheet} · </>}File = {file}</>
}

export function ReferenceTable({ label, headers, rows }: { label: string; headers: string[]; rows: ReactNode[][] }) {
  return <div className="formula-table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table>
      <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
      <tbody>{rows.map(([first, ...cells], index) => <tr key={index}>
        <th scope="row">{first}</th>{cells.map((cell, column) => <td key={column}>{cell}</td>)}
      </tr>)}</tbody>
    </table>
  </div>
}
