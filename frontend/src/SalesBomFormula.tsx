import type { ReactNode } from 'react'
import { FormulaDetails, ReferenceTable } from './FormulaReference'

type DetailRow = [string, ReactNode]
type Rule = { text: ReactNode; tone?: 'blue' | 'green' | 'purple' | 'amber' | 'red' }
type BomField = { column: string; name: string; description: string; rows: DetailRow[]; rules: Rule[] }
const calculation = '(Sales × SKU Weight in g) / (10,00,000 × divided)'
const groupKeys = ['INV_MATERIALCODE', 'MaterialDescription_Fg', 'Base_Quantity', 'PACKINGMATERIALCODE',
  'MaterialDescription', 'UOM', 'Pack_Quantity']
const fgPmKey = '(INV_MATERIALCODE | PACKINGMATERIALCODE)'
const groups = [
  'From Sales DB — direct copy', 'From Divided Lookup File', 'From Material Master', 'Computed',
]

function reference(name: string, location: string) {
  return <><strong>{name}</strong> · {location}</>
}

function output(column: string, name: string, suffix = ''): DetailRow {
  return ['Output', reference(name, 'Column ' + column + ' of BOM sheet' + suffix)]
}

const directFields = [
  ['A', 'INV_MATERIALCODE', 'FG code', 'inv_material_code'],
  ['B', 'MaterialDescription_Fg', 'FG description', 'material_description_fg'],
  ['C', 'Base_Quantity', 'Base quantity', 'base_quantity'],
  ['F', 'PACKING MATERIAL CODE', 'PM code', 'packing_material_code'],
  ['H', 'Material Description', 'PM description', 'material_description'],
  ['I', 'UOM', 'Unit of measure', 'uom'],
  ['J', 'Pack_Quantity', 'Pack quantity', 'pack_quantity'],
].map(([column, name, description, source]): BomField => ({
  column, name, description,
  rows: [['Source', reference(source, 'File = Sales DB')], output(column, name)],
  rules: [{ tone: 'blue', text: <b>{source} → {name}</b> }],
}))
directFields.push({
  column: 'K', name: 'Sales', description: 'Net sales qty for this 7-col combination — negative means returns exceed sales',
  rows: [['Source', reference('SUM(sales_qty)', 'File = Sales DB · grouped by 7 columns')], output('K', 'Sales')],
  rules: [
    { tone: 'blue', text: <>SUM(SalesQty) grouped by: {['INV_MATERIALCODE', 'PACKINGMATERIALCODE', ...groupKeys.filter(key => key !== 'INV_MATERIALCODE' && key !== 'PACKINGMATERIALCODE')].join(' · ')} → <b>Sales</b></> },
    { tone: 'amber', text: 'Negative value = returns exceed sales → negative footprint (reduces total)' },
  ],
})

const dividedFields = [
  ['D', 'Family Code', 'Family code for the (FG, PM) pair'],
  ['E', 'Family Description', 'Family description for the (FG, PM) pair'],
  ['S', 'divided', 'Pack quantity divisor for the (FG, PM) pair'],
].map(([column, name, description]): BomField => ({
  column, name, description,
  rows: [
    ['Compare', reference('INV_MATERIALCODE', 'BOM row')],
    ['Against', reference('INV_MATERIALCODE', 'File = Divided Lookup File')],
    ['Compare', reference('PACKINGMATERIALCODE', 'BOM row (composite key)')],
    ['Gets', reference(name, 'File = Divided Lookup File')],
    output(column, name),
  ],
  rules: [
    column === 'S' ? { tone: 'green', text: <>Pair found → <b>divided value</b> from Divided Lookup File</> }
      : { tone: 'green', text: <>{fgPmKey} → <b>{name}</b></> },
    ...(column === 'D' ? [{ tone: 'red' as const, text: 'Pair not found → row excluded from BOM entirely' }] : []),
    ...(column === 'S' ? [{ text: <>Pair not found / blank → defaults to <b>1</b></> }] : []),
  ],
}))

const masterFields = [
  { column: 'G', name: 'Parent Code', description: 'Parent material code', source: 'parentCode',
    rules: [{ tone: 'purple', text: <>PACKINGMATERIALCODE match → <b>parentCode</b></> }] },
  { column: 'L', name: 'Plastic / Non Plastic', description: '“Plastic” or “Non Plastic”', source: 'category → categoryFinal',
    rules: [
      { tone: 'amber', text: <>Category Final = <b>NP → “Non Plastic”</b></> },
      { tone: 'green', text: <>Category Final = <b>I / II / III → “Plastic”</b></> },
    ] },
  { column: 'M', name: 'Category', description: 'Sub-category (I <0.9 / I 0.9–4.9 / I >4.9 / II / III / NP)', source: 'category, volumeWeight',
    rules: [
      { tone: 'blue', text: 'Cat II / III / NP → copied as-is' },
      { tone: 'purple', text: 'Cat I + category encodes sub-bucket → use it directly' },
      { tone: 'purple', text: 'Cat I + no sub-bucket → read Volume/Weight: <0.9 / 0.9–4.9 / >4.9' },
      { text: <>Volume/Weight missing → default <b>I 0.9–4.9</b></> },
    ] },
  { column: 'N', name: 'Category Final', description: 'Top-level category (I / II / III / NP)', source: 'category',
    rules: [
      { tone: 'purple', text: <>I, CAT I, CAT-I, I &lt;0.9, I 0.9–4.9, I &gt;4.9 → <b>I</b></> },
      { tone: 'blue', text: <>II, CAT II, CAT-II → <b>II</b></> },
      { tone: 'green', text: <>III, CAT III, CAT-III → <b>III</b></> },
      { tone: 'amber', text: <>anything else → <b>NP</b> (footprint = 0)</> },
    ] },
  { column: 'O', name: 'SKU Weight in g', description: 'Packaging material weight in grams', source: 'skuWeightG',
    rules: [{ tone: 'purple', text: <>PACKINGMATERIALCODE match → <b>skuWeightG</b> (grams per unit)</> }] },
  { column: 'P', name: 'Volume/Weight', description: 'Volume/weight bucket (e.g. <0.9, >4.9)', source: 'volumeWeight',
    rules: [{ tone: 'purple', text: <>PACKINGMATERIALCODE match → <b>volumeWeight</b> bucket (e.g. &lt;0.9, &gt;4.9)</> }] },
  { column: 'Q', name: 'MOC', description: 'Material of construction (e.g. HDPE, PP, LDPE)', source: 'moc',
    rules: [{ tone: 'purple', text: <>PACKINGMATERIALCODE match → <b>moc</b> (e.g. HDPE, PP, LDPE)</> }] },
].map(({ column, name, description, source, rules }): BomField => ({
  column, name, description, rules: rules as Rule[],
  rows: [
    ['Compare', reference('PACKINGMATERIALCODE', 'BOM row')],
    ['Against', reference('Packaging Material Code', 'File = Material Master')],
    ['Gets', reference(source, 'File = Material Master')],
    output(column, name, column === 'M' ? ' (sub-category)' : ''),
  ],
}))

const computedFields: BomField[] = [
  {
    column: 'R', name: 'Footprint', description: 'Plastic footprint in metric tons',
    rows: [
      ['Uses', reference('Sales', 'Column K — SUM(sales_qty) for this 7-col combination')],
      ['Uses', reference('SKU Weight in g', 'Column O — from Material Master')],
      ['Uses', reference('divided', 'Column S — from Divided Lookup File (defaults to 1)')],
      ['Uses', reference('Plastic / Non Plastic', 'Column L — must be “Plastic”')],
      ['Uses', reference('Category Final', 'Column N — must not be NP')],
      output('R', 'Footprint', ' (metric tonnes)'),
    ],
    rules: [
      { tone: 'green', text: <>All 4 conditions must be true:<br />
        ① Plastic / Non Plastic = “Plastic” ② Sales ≠ 0 ③ SKU Weight in g &gt; 0 ④ Category Final ≠ NP<br />
        → Footprint (MT) = <b>{calculation}</b></> },
      { text: <>Any one condition fails → <b>Footprint = 0</b> (row still appears in BOM, just contributes nothing)</> },
    ],
  },
  { column: 'T', name: 'Remarks', description: '(blank)',
    rows: [output('T', 'Remarks'), ['Note', 'Always blank — empty string written to every row.']],
    rules: [{ text: 'Always → “” (empty)' }] },
]

const salesSteps = [
  'All 4 quarterly sales files are stored in one Postgres sales table, scoped by financial year.',
  'At report time, the table is queried with GROUP BY on 7 columns — one row per unique combination, with SalesQty summed across all matching rows.',
  'Each grouped row is looked up in the Divided Lookup File by ' + fgPmKey + ' → gets familyCode, familyDescription, divided. If the pair is not found, the row is excluded from the BOM.',
  'Each grouped row is looked up in Material Master by PACKINGMATERIALCODE → gets skuWeightG, category, volumeWeight, MOC, parentCode. If not found, the row is skipped.',
  'Footprint is computed: (SalesQty × SKU Weight in g) / (10,00,000 × divided) when Plastic, else 0.',
]
const footprintInputs = [
  ['Sales', 'Sales Files', 'SUM(SalesQty) grouped by 7 columns (' + groupKeys.join(', ') + '). One value per unique combination.'],
  ['SKU Weight in g', 'Material Master', 'Packaging material weight in grams. Fetched from Material Master by PACKINGMATERIALCODE.'],
  ['divided', 'Divided Lookup File', 'Pack quantity divisor keyed by ' + fgPmKey + '. Defaults to 1 when pair not found.'],
  ['Plastic / Non Plastic', 'Material Master', 'If Category Final is NP → “Non Plastic”. Anything else → “Plastic”.'],
]
const preconditions = [
  'Plastic / Non Plastic = “Plastic” — derived from Category Final; NP → “Non Plastic”',
  'SKU Weight in g > 0',
  'Sales ≠ 0 — negative values (returns/credits) produce negative footprint, correctly reducing the total',
  'Category Final ≠ NP',
]

export function SalesBomFormula() {
  const fields = [directFields, dividedFields, masterFields, computedFields]
  return <>
    <header className="formula-section-heading">
      <h2>BOM (Bill of Materials)</h2>
      <p>One row per (FG, PM) pair. Data from Sales Files, Material Master, and Divided Lookup File. Footprint (MT) computed per row.</p>
    </header>
    {groups.map((title, index) => <section className="formula-group sales-bom-group" key={title}>
      <h3><span>GROUP {index + 1}</span>{title}</h3>
      {fields[index].map(({ column, name, description, rows, rules }) => <article className="formula-example" key={column}>
        <h4>{column}) {name}</h4><p>{description}</p>
        <FormulaDetails rows={rows} />
        {rules.map(({ text, tone }, rule) => <p className="formula-callout" data-tone={tone} key={rule}>{text}</p>)}
      </article>)}
    </section>)}
    <section className="formula-group">
      <h3>Sales Col in BOM File</h3>
      <p>Sales = SUM(SalesQty) GROUP BY the 7 columns above, filtered to the selected financial year</p>
      <ReferenceTable label="Sales column process" headers={['Step', 'Description']}
        rows={salesSteps.map((step, index) => [String(index + 1), step])} />
      <ReferenceTable label="BOM grouping columns" headers={['#', 'BOM column → Sales DB column']}
        rows={groupKeys.map((name, index) => [String(index + 1), name + (name === 'PACKINGMATERIALCODE' ? ' — also join key to Material Master' : '')])} />
      <p>Rows whose {fgPmKey} pair is not in the Divided Lookup File are excluded from the BOM and do not contribute to the footprint.</p>
    </section>
    <section className="formula-group">
      <h3>Footprint Formula</h3>
      <pre className="formula-callout" data-tone="blue">{`IF Plastic / Non Plastic == "Plastic"
   AND Sales != 0
   AND SKU Weight in g > 0
   AND Category Final != "NP":
   Footprint (MT) = ${calculation}
ELSE:
   Footprint (MT) = 0`}</pre>
      <ul className="sales-bom-notes">
        <li>÷ 10,00,000 — converts grams to metric tonnes (1 MT = 10,00,000 g)</li>
        <li>÷ divided — pack quantity divisor. Example: a drum shared across 15 SKUs → divided = 15, only 1/15th of packaging weight attributed to each.</li>
      </ul>
      <ReferenceTable label="Footprint inputs" headers={['Input', 'Source', 'Description']} rows={footprintInputs} />
    </section>
    <section className="formula-group">
      <h3>Preconditions</h3>
      <p>Footprint (MT) = 0 if any condition fails</p>
      <ReferenceTable label="Footprint preconditions" headers={['#', 'Condition']}
        rows={preconditions.map((condition, index) => [String(index + 1), condition])} />
    </section>
  </>
}
