import { useState, type ReactNode } from 'react'
import { Database, FileSpreadsheet, Table2 } from 'lucide-react'
import { FormulaDetails, FormulaViewTabs, type FormulaView } from './FormulaReference'
import { SalesBomFormula } from './SalesBomFormula'
import { CategoryWiseFormula, FgFactorFormula, FgWisePivotFormula, PortalFormula, SalesPivotFormula,
  StateBreakdownFormula, StatewiseCategoryFormula } from './SalesOutputReferences'

type Field = { name: string; description: string; rows: [string, ReactNode][] }
type InputReference = {
  name: string
  title: string
  introduction: ReactNode[]
  groups: { title: string; fields: Field[] }[]
  unused?: { description: string; columns: string[] }
  note?: ReactNode
}
const masterFile = 'Material Master.xlsx'
const salesFile = 'Sales Files (Q1–Q4)'
const lookupFile = 'bom-lookup.csv'
const footprint = '(SalesQty × SKU Weight in g) / (10,00,000 × divided)'
const outputSections = [
  { name: 'BOM', Reference: SalesBomFormula },
  { name: 'Category wise', Reference: CategoryWiseFormula },
  { name: 'FG Factor Calculation', Reference: FgFactorFormula },
  { name: 'Statewise Category', Reference: StatewiseCategoryFormula },
  { name: 'State Wise-Cat Breakdown Pivot', Reference: StateBreakdownFormula },
  { name: 'Sales Wise- PIL (Portal) Format', Reference: PortalFormula },
  { name: 'FG wise Pivot', Reference: FgWisePivotFormula },
  { name: 'Sales Pivot', Reference: SalesPivotFormula },
]

function masterColumn(name: string) {
  return <><strong>{name}</strong> · Sheet = Material Master · File = {masterFile}</>
}

function fileColumn(name: string, file: string) {
  return <><strong>{name}</strong> · File = {file}</>
}

const salesGroupKeys = [
  ['INV_MATERIALCODE', 'Finished Goods (FG) product code — uniquely identifies the finished product being sold.',
    'Primary join key with Divided Lookup File (together with PACKINGMATERIALCODE) to bring in Family Code, Family Description, and divided. Also used to group state-wise sales for state distribution.'],
  ['PACKINGMATERIALCODE', 'Unique code for the packing material used for this product (e.g. a plastic film, label, or box).',
    'Join key to Material Master (Packaging Material Code column) → gets SKU Weight in g, Category, Volume/Weight, MOC.'],
  ['MaterialDescription_Fg', 'Description of the Finished Goods product (e.g. “FEVICRYL CLR SHD 15 LGT GRN-15 ML”).',
    'Copied to Generated BOM File → FG description column.'],
  ['Base_Quantity', 'Number of FG units bundled into one standard pack (e.g. 10 units per pack).', 'Copied to Generated BOM File.'],
  ['MaterialDescription', 'Name/description of the packing material (e.g. “T/CRTL ACRY CLR ITEM CODE STICKER”).',
    'Copied to Generated BOM File as the packing material description.'],
  ['UOM', 'Unit of measure in which SalesQty and Base_Quantity are expressed (e.g. EA, KGS, LITERS).', 'Copied to Generated BOM File.'],
  ['Pack_Quantity', 'Amount of packing material per standard pack.', 'Copied to Generated BOM File.'],
]

const inputReferences: InputReference[] = [
  {
    name: 'Material Master',
    title: 'Material Master (.xlsx)',
    introduction: [
      <>13 columns · Sheet = Material Master · File = {masterFile}</>,
      <>Provides packaging weight, category, MOC, and parent code. Looked up by <strong>PACKINGMATERIALCODE</strong> from the Sales Files during BOM generation.</>,
    ],
    groups: [
      { title: 'Identity — Join Key', fields: [
        { name: 'Packaging Material Code', description: 'Unique identifier for each physical packaging material (bag, label, drum, box, etc.).', rows: [
          ['Matched by', <><strong>PACKINGMATERIALCODE</strong> · from Sales Files · Sheet = Material Master · File = {masterFile}</>],
          ['Gets', 'All other columns below (SKU Weight, Category, Volume/Weight, MOC, Parent Code) are pulled for the matched row.'],
          ['If missing', 'Sales row is excluded — does not appear in the BOM and does not contribute to the footprint.'],
        ] },
        { name: 'Parent Code', description: 'Parent material code of the packaging material.', rows: [
          ['Source', masterColumn('Parent Code')], ['Gets', 'Copied to Generated BOM File → “Parent Code” column.'],
        ] },
      ] },
      { title: 'Footprint Inputs', fields: [
        { name: 'SKU Weight in g', description: 'Weight of the packaging material in grams.', rows: [
          ['Source', masterColumn('SKU Weight in g')], ['Output', 'Weight multiplier in footprint formula: ' + footprint],
          ['If zero', 'Footprint for that row = 0 (guard against divide-by-zero).'],
        ] },
        { name: 'Category', description: 'EPR category of the packaging material (e.g. I, II, III, PWM-NA).', rows: [
          ['Source', masterColumn('Category')],
          ['Output', 'Resolved to Category Final: I → Cat I · II → Cat II · III → Cat III · anything else (PWM-NA, TBC, blank) → NP (footprint = 0).'],
          ['If blank', 'Treated as NP → footprint = 0.'],
        ] },
        { name: 'Volume/Weight', description: 'Volume or weight range (e.g. <0.9, 0.9–4.9, >4.9 in litres). Used only for Cat I sub-bucket.', rows: [
          ['Source', masterColumn('Volume/Weight')],
          ['Output', 'Determines Cat I sub-category: <0.9 → I <0.9 · 0.9–4.9 → I 0.9–4.9 · >4.9 → I >4.9. Ignored when Category column already encodes the sub-bucket (e.g. “I <0.9”).'],
          ['If blank', 'Cat I rows default to sub-category I 0.9–4.9. Ignored for Cat II / III / NP.'],
        ] },
        { name: 'MOC', description: 'Material of construction (e.g. HDPE, PP, LDPE).', rows: [
          ['Source', masterColumn('MOC')], ['Output', 'Copied to Generated BOM File → “MOC” column. Display only — not used in footprint arithmetic.'],
        ] },
      ] },
    ],
    unused: {
      description: '7 columns — read from file but not used in any calculation',
      columns: ['Mother Code', 'Parent Description', 'Material Description', 'UOM', 'SKU Weight Working', 'Source', 'Remarks'],
    },
    note: <p><b>NOTE</b> If a sales row’s PACKINGMATERIALCODE is not found in Material Master, that particular row is excluded.</p>,
  },
  {
    name: 'Sales Files',
    title: 'Sales Files',
    introduction: [
      'Four quarterly sales Excel files (Q1: Apr–Jun, Q2: Jul–Sep, Q3: Oct–Dec, Q4: Jan–Mar) uploaded per financial year.',
      <>All 4 quarterly files are stored in one Postgres sales table scoped by financial year. At report time the table is queried with <strong>GROUP BY 7 columns</strong> — SalesQty summed — to produce one BOM row per unique (FG × PM) combination.</>,
    ],
    groups: [
      { title: '7-Column Group-By Key — uniquely identifies a (FG, PM) combination', fields: salesGroupKeys.map(([name, description, output]) => ({
        name, description, rows: [
          ['Source', fileColumn(name, salesFile)], ['Groups by', 'Part of the 7-column GROUP BY key.'], ['Output', output],
        ],
      })) },
      { title: 'Footprint & State Distribution Inputs', fields: [
        { name: 'SalesQty', description: 'Number of finished goods units sold.', rows: [
          ['Source', fileColumn('SalesQty', salesFile)],
          ['Output', 'SUM(SalesQty) across all rows with the same 7-column key → direct input to footprint formula: ' + footprint + '.'],
        ] },
        { name: 'State', description: 'State name from the sales file (e.g. “Maharashtra”, “Andhra Pradesh”).', rows: [
          ['Source', fileColumn('State', salesFile)],
          ['Output', 'Used to group state-wise sales per FG code. Determines how much of each product was sold in each state, which drives the state-wise footprint distribution.'],
        ] },
      ] },
    ],
    unused: { description: '4 columns — present in file but not used in any calculation', columns: ['DivisionCode', 'yyyymm', 'Calculation_A', 'Calculation_B'] },
  },
  {
    name: 'Divided Lookup File',
    title: 'Divided Lookup File',
    introduction: [
      'File = ' + lookupFile,
      <>Provides Family Code, Family Description, and the <strong>divided</strong> divisor keyed by (INV_MATERIALCODE | PACKING_MATERIAL_CODE). Also acts as a row filter — only (FG, PM) pairs present in this file are included in the BOM.</>,
    ],
    groups: [
      { title: 'Composite Join Key', fields: [
        { name: 'INV_MATERIALCODE', description: 'Finished Goods (FG) product code.', rows: [
          ['Matched by', <><strong>INV_MATERIALCODE</strong> · from Sales Files · File = {salesFile}</>],
          ['With', <><strong>PACKING_MATERIAL_CODE</strong> · forms the composite key that uniquely identifies a (FG, PM) pair.</>],
          ['If missing', 'Sales row is excluded from BOM and does not contribute to footprint.'],
        ] },
        { name: 'PACKING_MATERIAL_CODE', description: 'Packing material code.', rows: [
          ['Matched by', <><strong>PACKINGMATERIALCODE</strong> · from Sales Files · File = {salesFile}</>],
          ['With', <><strong>INV_MATERIALCODE</strong> · forms the composite key. Together they uniquely identify a (FG, PM) pair.</>],
        ] },
      ] },
      { title: 'Values Retrieved on Match', fields: [
        { name: 'Family Code', description: 'Product family code for the (FG, PM) pair.', rows: [
          ['Source', fileColumn('Family Code', lookupFile)], ['Output', 'Copied to Generated BOM File → “Family Code” column.'],
        ] },
        { name: 'Family Description', description: 'Product family name for the (FG, PM) pair.', rows: [
          ['Source', fileColumn('Family Description', lookupFile)], ['Output', 'Copied to Generated BOM File → “Family Description” column.'],
        ] },
        { name: 'divided', description: 'Pack quantity divisor. Example: a drum shared across 15 SKUs → divided = 15, so only 1/15th of packaging weight is attributed to each.', rows: [
          ['Source', fileColumn('divided', lookupFile)], ['Output', 'Denominator in footprint formula: ' + footprint + '.'],
          ['Default', 'Defaults to 1 when value is missing or zero.'],
        ] },
      ] },
    ],
    note: <><b>NOTE</b>
      <p>For each sales row, the system looks up the (INV_MATERIALCODE | PACKINGMATERIALCODE) pair in this file. If found, it reads Family Code, Family Description, and divided. If not found, the sales row is skipped entirely — it does not appear in the BOM or contribute to the footprint.</p>
      <p>The sales DB contains every sales combination across all products. The filter ensures only intended (FG, PM) combinations are reported.</p>
    </>,
  },
]

export function SalesFormula() {
  const [view, setView] = useState<FormulaView>('input')
  const [selected, setSelected] = useState(0)
  const [selectedOutput, setSelectedOutput] = useState(0)
  const reference = inputReferences[selected]
  const { name: outputName, Reference: OutputReference } = outputSections[selectedOutput]
  return <>
    <FormulaViewTabs label="Sales formula view" view={view} setView={setView} />
    {view === 'input' ? <div className="formula-layout">
      <aside className="formula-sidebar">
        <span>Footprint</span>
        <div role="group" aria-label="Sales input sections">
          {inputReferences.map(({ name }, index) => {
            const Icon = name === 'Sales Files' ? Database : FileSpreadsheet
            return <button key={name} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
              <Icon aria-hidden="true" />{name}
            </button>
          })}
        </div>
      </aside>
      <div className="formula-content sales-formula-content" key={reference.name} role="region"
        aria-label={reference.name + ' input reference'} tabIndex={0}>
        <header className="formula-section-heading">
          <h2>{reference.title}</h2>
          {reference.introduction.map((line, index) => <p key={index}>{line}</p>)}
        </header>
        {reference.groups.map(({ title, fields }, index) => <section className="formula-group" key={title}>
          <h3><span>GROUP {index + 1}</span>{title}</h3>
          {fields.map(({ name, description, rows }) => <article className="formula-example" key={name}>
            <h4>{name}</h4><p>{description}</p><FormulaDetails rows={rows} />
          </article>)}
        </section>)}
        {reference.unused && <section className="formula-group formula-references">
          <h3><span>UNUSED</span>{reference.unused.description}</h3>
          <ul>{reference.unused.columns.map(name => <li key={name}>{name}</li>)}</ul>
        </section>}
        {reference.note && <div className="formula-callout sales-formula-note" data-tone="amber">{reference.note}</div>}
      </div>
    </div> : <div className="formula-layout">
      <aside className="formula-sidebar">
        <span>Footprint</span>
        <div role="group" aria-label="Sales output sections">
          {outputSections.map(({ name }, index) => <button key={name} type="button" aria-pressed={selectedOutput === index}
            onClick={() => setSelectedOutput(index)}>
            <Table2 aria-hidden="true" />{name}
          </button>)}
        </div>
      </aside>
      <div className="formula-content sales-output-content" key={outputName} role="region" aria-label="Sales output reference" tabIndex={0}>
        <OutputReference />
      </div>
    </div>}
  </>
}
