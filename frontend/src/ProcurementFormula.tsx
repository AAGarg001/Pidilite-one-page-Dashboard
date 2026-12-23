import { useState } from 'react'
import { ShoppingCart } from 'lucide-react'
import { FormulaColumn as Column, FormulaDetails, FormulaViewTabs, type FormulaView } from './FormulaReference'

const inputFile = 'PIL_GRN_Procurement FY 2024-25_Input2.xlsx'
const masterFile = 'Material Master_Input.xlsx'
const outputFile = 'output_<timestamp>.xlsx'
const inputSheet = 'GRN Dump from Apr-Mar 25 - 26'
const outputSheet = 'GRN Dump'

const inputGroups = [
  {
    title: 'Lookup Keys',
    fields: [
      ['Material', 'Material code (= FG Code). Primary key for all lookups.',
        'Looked up against Packaging Material Code in Material Master → drives Plastic/Non Plastic, Conversion Factor, and EPR Category. Also looked up in BOM and SKU Master.'],
      ['Specs Code', 'Mother Code — used as Packaging Material Code for BOM and Material Master lookups.',
        'Secondary lookup key for BOM and Material Master when Material alone is insufficient.'],
      ['Material 16 Digit', '16-digit material code. Secondary reference.',
        'Alternate lookup key — secondary reference used alongside Material.'],
      ['Material Group', 'SAP material group code.', 'Used as a lookup dimension for grouping and classification.'],
    ],
  },
  {
    title: 'Calculation Inputs',
    fields: [
      ['GR Qty', 'Goods Received Quantity.',
        'Numerator in Plastic Quantity formula. Branched by Correct UOM: KG → GR Qty ÷ 1,000 · EA → (GR Qty × CF) ÷ 10,00,000 · TH → (GR Qty × CF) ÷ 1,000.'],
      ['Correct UOM', 'Unit of measure for GR Qty. Drives which formula branch is applied.',
        'Selects the Plastic Quantity branch: KG → divide by 1,000 · EA → multiply by CF then divide by 10,00,000 · TH → multiply by CF then divide by 1,000.'],
      ['Material Group Description', 'Material classification. Used together with PM Category for Plastic / Other Than Plastic logic.',
        'One of two classification inputs for the Plastic / Other Than Plastic determination.'],
      ['PM CATEGORY', 'Packaging Material Category (e.g. PLASTIC HDPE, PAPER, SHIPPER).',
        'Second classification input. Combined with Material Group Description to determine whether a row is Plastic or Other Than Plastic.'],
    ],
  },
]
const referenceFields = ['Purchase Order Number', 'PO Date', 'Vendor Number', 'Vendor Code', 'Vendor Name',
  'Material Description', 'Plant', 'PO Qty', 'GRN Date', 'GRN Month']

function InputReference() {
  return <>
    <header className="formula-section-heading">
      <h2 id="formula-current-section">GRN Input Columns</h2>
      <p>18 columns · File = {inputFile}</p>
      <p>Goods Received Note (GRN) columns — used as reference, lookup keys, or calculation inputs for the Procurement GRN script.</p>
    </header>
    {inputGroups.map(({ title, fields }, index) => <section className="formula-group" key={title}>
      <h3><span>GROUP {index + 1}</span>{title}</h3>
      {fields.map(([name, description, output]) => <article className="formula-example" key={name}>
        <h4>{name}</h4><p>{description}</p>
        <FormulaDetails rows={[['Source', <Column name={name} file={inputFile} />], ['Output', output]]} />
      </article>)}
    </section>)}
    <section className="formula-group formula-references">
      <h3><span>REFERENCE ONLY</span>10 columns — carried through to output but not used in any calculation</h3>
      <ul>{referenceFields.map(name => <li key={name}>{name}</li>)}</ul>
    </section>
  </>
}

const sourceMaterial = <Column name="Material Code" sheet={inputSheet} file={inputFile} />
const packagingMaterial = <Column name="Packaging Material Code" sheet="Material Master" file={masterFile} />
const plasticType = <Column name="Plastic/Non Plastic" sheet={outputSheet} file={outputFile} />
const plasticQuantity = <Column name="Plastic Quantity (MT)" sheet={outputSheet} file={outputFile} />
const conversionFactor = <Column name="Conversion Factor" sheet={outputSheet} file={outputFile} />
const eprCategory = <Column name="EPR Category" sheet={outputSheet} file={outputFile} />
const groups = ['I', 'II', 'III', 'NA', 'PWM-NA']
const unitRules = [
  { unit: 'KG', label: 'Kilogram', formula: 'GR Qty ÷ 1,000', example: '2,500 KG → 2.5 MT',
    detail: 'GR Qty is already in KG — divide by 1,000 to convert to MT. Conversion Factor not needed.' },
  { unit: 'TH', label: 'Thousand', formula: '(GR Qty × Conversion Factor) ÷ 1,000', example: '500 TH, CF=2000g → 1 MT',
    detail: 'GR Qty is in thousands of units. Multiply by Conversion Factor (weight per unit in grams) to get total grams across all units in the batch, then ÷ 10,00,000 to convert grams to MT. Simplified: GR Qty × CF ÷ 1,000.' },
  { unit: 'EA', label: 'Each (per unit)', formula: '(GR Qty × Conversion Factor) ÷ 10,00,000', example: '1,000 EA, CF=500g → 0.5 MT',
    detail: 'GR Qty is in individual units (each). Multiply by Conversion Factor (weight per unit in grams) to get total grams, then ÷ 10,00,000 to convert grams to MT.' },
]

function OutputReference() {
  return <>
    <section className="formula-output">
      <h2 id="formula-current-section">1) Plastic/Non Plastic</h2>
      <FormulaDetails rows={[
        ['Compare', sourceMaterial], ['Against', packagingMaterial],
        ['Gets', <Column name="Plastic/Non Plastic" sheet="Material Master" file={masterFile} />], ['Output', plasticType],
      ]} />
      <div className="formula-outcomes">
        <p data-tone="green">MM value = “Plastic” → <b>“Plastic”</b></p>
        <p data-tone="amber">MM value = “Non Plastic” → <b>“Non Plastic”</b></p>
        <p>Not found in MM → <b>“NA”</b></p>
      </div>
      <p>Raw column read from Material Master — not derived from Category. Different from BOM flow where Plastic/Non Plastic is computed from Category Final.</p>
    </section>
    <section className="formula-output">
      <h2>2) Conversion Factor</h2>
      <FormulaDetails rows={[
        ['Compare', sourceMaterial], ['Against', packagingMaterial],
        ['Gets', <Column name="SKU Weight in g" sheet="Material Master" file={masterFile} />], ['Output', conversionFactor],
        ['Note', <>Only populated when <strong>Plastic/Non Plastic = “Plastic”</strong>. If row is “Non Plastic” or material code not found → writes <b>“NA”</b>.</>],
      ]} />
      <div className="formula-outcomes">
        <p data-tone="blue">Plastic row + found → <b>SKU Weight in g value</b></p>
        <p>Non Plastic / not found → <b>“NA”</b></p>
      </div>
    </section>
    <section className="formula-output">
      <h2>3) Plastic Quantity (MT)</h2>
      <FormulaDetails rows={[
        ['Compare', <>{plasticType} — if not “Plastic” → writes “NA”</>],
        ['Compare', <Column name="Correct UoM" sheet={inputSheet} file={inputFile} />],
        ['Uses', <Column name="GR Qty" sheet={inputSheet} file={inputFile} />],
        ['Uses', conversionFactor], ['Output', plasticQuantity],
      ]} />
      <ul className="formula-callout" data-tone="amber">
        <li>Plastic/Non Plastic ≠ “Plastic” → <b>“NA”</b></li>
        <li>Conversion Factor = “NA” (required for UoM = EA or TH) → <b>“NA”</b></li>
        <li>UoM not in {'{ KG, EA, TH }'} → <b>“NA”</b></li>
      </ul>
      {unitRules.map(({ unit, label, formula, example, detail }) => <article className="formula-unit" key={unit}>
        <div><b>UOM = {unit}</b><small>({label})</small></div>
        <div><header><strong>Plastic Qty (MT) = {formula}</strong><small>e.g. {example}</small></header><p>{detail}</p></div>
      </article>)}
    </section>
    <section className="formula-output">
      <h2>4) EPR Category</h2>
      <FormulaDetails rows={[
        ['Compare', sourceMaterial], ['Against', packagingMaterial],
        ['Gets', <Column name="Category" sheet="Material Master" file={masterFile} />], ['Output', eprCategory],
      ]} />
      <div className="formula-outcomes formula-categories">
        <p data-tone="purple"><b>I</b><small>I, CAT I, CAT-I, I &lt;0.9, I 0.9–4.9, I &gt;4.9</small></p>
        <p data-tone="blue"><b>II</b><small>II, CAT II, CAT-II</small></p>
        <p data-tone="green"><b>III</b><small>III, CAT III, CAT-III</small></p>
        <p data-tone="amber"><b>PWM-NA</b><small>PWM-NA, NP</small></p>
      </div>
      <p className="formula-callout">Blank Category in Material Master → <b>“NA”</b> · Not found in Material Master → <b>“NA”</b></p>
    </section>
    <section className="formula-output">
      <h2>5) Category Level (Summary Sheet)</h2>
      <p>Aggregated from Plastic Quantity (MT), grouped by EPR Category. Rows where Plastic Qty = “NA” are excluded from the sum.</p>
      <FormulaDetails rows={[
        ['Uses', plasticQuantity], ['Groups by', eprCategory], ['Output', <Column sheet="Category level" file={outputFile} />],
      ]} />
      <div className="formula-table-scroll" role="region" aria-label="Category level formula table" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Row Labels</th><th scope="col">Sum of Plastic Quantity (MT)</th></tr></thead>
          <tbody>{groups.map(group => <tr key={group}><th scope="row">{group}</th><td>SUM of Plastic Qty (MT) where EPR Category = “{group}”</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Grand Total</th><td>SUM of {groups.join(' + ')}</td></tr></tfoot>
        </table>
      </div>
      <p className="formula-callout">Categories with zero total are still shown. “NA” rows = material codes not found in Material Master, or with blank Category.</p>
    </section>
    <section className="formula-output">
      <h2>6) Vendor wise (Summary Sheet)</h2>
      <p>Aggregated from Plastic Quantity (MT), grouped by Vendor Name × EPR Category. Only numeric Plastic Qty rows contribute.</p>
      <FormulaDetails rows={[
        ['Uses', <Column name="Vendor Name" sheet={inputSheet} file={inputFile} />], ['Uses', plasticQuantity],
        ['Groups by', eprCategory], ['Output', <Column sheet="Vendor wise" file={outputFile} />],
      ]} />
      <div className="formula-table-scroll" role="region" aria-label="Vendor wise formula table" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Row Labels</th>{groups.map(group => <th scope="col" key={group}>{group}</th>)}<th scope="col">Grand Total</th></tr></thead>
          <tbody>
            <tr><th scope="row">Vendor A</th>{groups.map(group => <td key={group}>SUM where cat = “{group}”</td>)}<td>SUM of all cats</td></tr>
            <tr><th scope="row">Vendor B … (sorted A→Z)</th><td colSpan={6}>…</td></tr>
          </tbody>
          <tfoot><tr><th scope="row">Grand Total</th>
            {groups.map(group => <td key={group}>SUM of all vendors cat “{group}”</td>)}<td>SUM of all</td>
          </tr></tfoot>
        </table>
      </div>
      <p className="formula-callout">Vendors sorted by Grand Total descending (highest plastic quantity first). Zero totals shown as “–”. Grand Total row at the bottom.</p>
    </section>
  </>
}

export function ProcurementFormula() {
  const [view, setView] = useState<FormulaView>('input')
  const input = view === 'input'
  return <>
    <FormulaViewTabs label="Procurement formula view" view={view} setView={setView} />
    <div className="formula-layout">
      <aside className="formula-sidebar">
        <span>Procurement</span>
        <button type="button" onClick={() => {
          document.getElementById('formula-current-section')?.scrollIntoView({ block: 'start' })
        }}><ShoppingCart aria-hidden="true" />{input ? 'GRN Input Columns' : 'GRN Dump'}</button>
      </aside>
      <div className="formula-content" key={view} role="region" aria-label={input ? 'Procurement input reference' : 'Procurement output reference'} tabIndex={0}>
        {input ? <InputReference /> : <OutputReference />}
      </div>
    </div>
  </>
}
