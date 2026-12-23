import type { ReactNode } from 'react'
import { FormulaColumn, FormulaDetails, ReferenceTable } from './FormulaReference'

const file = 'Plastic_Consumption_<FY>_<timestamp>.xlsx'
const salesFile = 'Sales Files (Q1–Q4)'
const categories = ['I', 'II', 'III']
const factorSheet = 'FG Factor Calculation'
const stateSheet = 'Statewise Category'
const statePivotSheet = 'State Wise-Cat Breakdown Pivot'
const portalSheet = 'Sales Wise- PIL (Portal) Format'
const fgSheet = 'FG wise Pivot'
const salesPivotSheet = 'Sales Pivot'
const fgCode = 'INV_MATERIALCODE'
const fgDescription = 'MaterialDescription_Fg'

function column(sheet: string, name?: string, details?: string) {
  return <><FormulaColumn sheet={sheet} file={file} name={name} />{details && <> · {details}</>}</>
}

function salesColumn(name: string, details?: string) {
  return <><strong>{name}</strong>{details && <> · {details}</>} · Sheet = Sales DB · File = {salesFile}</>
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return <header className="formula-section-heading"><h2>{title}</h2><p>{children}</p></header>
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <h3 className="formula-reference-group"><span>{label}</span>{children}</h3>
}

function Field({ title, description, rows }: { title: string; description: string; rows: [string, ReactNode][] }) {
  return <article className="formula-example">
    <h4>{title}</h4>{description && <p>{description}</p>}<FormulaDetails rows={rows} />
  </article>
}

export function CategoryWiseFormula() {
  return <>
    <Heading title="Category wise">Total plastic footprint in MT grouped by EPR category.</Heading>
    <section className="formula-group">
      <Field title="1) Sum of Footprint" description="Aggregated from the BOM sheet — footprint (MT) summed and grouped by Category Final."
        rows={[
          ['Uses', column('BOM', 'Footprint')], ['Groups by', column('BOM', 'Category Final')], ['Output', column('Category wise')],
        ]} />
      <ReferenceTable label="Category footprint sums" headers={['Row Labels', 'Sum of Footprint (MT)']} rows={[
        ...categories.map(cat => ['Cat ' + cat, 'SUM of Footprint (MT) where Category Final = “' + cat + '”']),
        ['NP', 'Always 0 — NP rows are excluded from the footprint calculation'],
        [<b>Grand Total</b>, <b>SUM of Cat I + Cat II + Cat III + NP</b>],
      ]} />
      <p className="formula-callout">NP (Non Plastic) is always 0 — rows with Category Final = NP fail the Plastic gate, so their footprint is never accumulated. The NP row is still shown for completeness.</p>
    </section>
    <section className="formula-group">
      <h3>2) Category % share</h3>
      <p>Each category’s share of the total footprint. Returns 0 when total footprint is 0.</p>
      <p className="formula-callout" data-tone="green">% = (Category Footprint MT ÷ Total Footprint MT) × 100</p>
    </section>
  </>
}

function FgCategoryFields({ sheet, factors = false }: { sheet: string; factors?: boolean }) {
  return <>{categories.map((cat, index) => {
    const name = factors ? 'Footprint Cat ' + cat + ' (MT)' : 'Cat ' + cat
    return <Field key={cat} title={factors ? 'DEF'[index] + ') ' + name : name}
      description={factors ? 'Total Cat ' + cat + ' footprint across all matched PM rows for this FG' : 'Cat ' + cat + ' footprint for this FG'}
      rows={[
        ['Uses', column('BOM', 'Footprint', 'where Category Final = “' + cat + '”')],
        ['Groups by', <><strong>{fgCode}</strong> · summed per FG</>],
        ['Output', column(sheet, name, '= SUM of Footprint where Category Final = “' + cat + '” · blank cell when 0')],
      ]} />
  })}</>
}

export function FgFactorFormula() {
  return <>
    <Heading title="Sheet — FG Factor Calculation">One row per matched FG code — shows the combined footprint and per-category ratios used as a reference. Sorted by total footprint descending.</Heading>
    <section className="formula-group">
      <Group label="GROUP KEY">One row per matched FG code — aggregated from BOM by INV_MATERIALCODE, sorted by Total Footprint (MT) descending</Group>
      <Field title={'A) ' + fgCode} description="FG product code — the group key for this sheet" rows={[
        ['Uses', column('BOM', fgCode)],
        ['Groups by', <><strong>{fgCode}</strong> · one row per distinct FG code · only matched = true rows (Plastic, SKU Weight &gt; 0, Sales ≠ 0, Category Final ≠ NP)</>],
        ['Output', column(factorSheet, fgCode)],
      ]} />
      <Field title="B) Material Description" description="FG product description" rows={[
        ['Uses', column('BOM', fgDescription)],
        ['Output', column(factorSheet, 'Material Description', 'first-seen description across the FG’s BOM rows')],
      ]} />
      <Field title="C) National Sales Qty" description="Total units sold nationally for this FG" rows={[
        ['Uses', column('BOM', 'Sales')],
        ['Output', column(factorSheet, 'National Sales Qty', 'same national figure repeated on every PM row → taken first-seen, NOT summed')],
      ]} />
      <FgCategoryFields sheet={factorSheet} factors />
      <Field title="G) Total Footprint (MT)" description="Cat I + Cat II + Cat III footprint combined for this FG" rows={[
        ['Uses', column('BOM', 'Footprint', 'all matched rows for this FG')], ['Groups by', <><strong>{fgCode}</strong> · summed per FG</>],
        ['Output', column(factorSheet, 'Total Footprint (MT)', '= SUM of Footprint across all matched PM rows (= Cat I + Cat II + Cat III) · sort key, descending')],
      ]} />
    </section>
    <section className="formula-group">
      <Group label="COMPUTED">Per-category rate (MT per unit sold) — a display reference; state distribution uses sales shares</Group>
      {categories.map((cat, index) => <Field key={cat} title={'HIJ'[index] + ') Factor Cat ' + cat} description={'Cat ' + cat + ' footprint per unit sold (reference column)'}
        rows={[
          ['Uses', <><strong>Footprint Cat {cat} (MT)</strong> · Column {'DEF'[index]}</>],
          ['Uses', <><strong>National Sales Qty</strong> · Column C</>],
          ['Output', column(factorSheet, 'Factor Cat ' + cat, '= Footprint Cat ' + cat + ' (MT) ÷ National Sales Qty · 0 → blank cell')],
        ]} />)}
    </section>
    <section className="formula-group">
      <h3>How footprint is distributed to states</h3>
      <p>The Statewise sheets use each state’s share of the FG’s sales to split the national footprint. The per-unit Factor columns are display references.</p>
      <FormulaDetails rows={[
        ['State share per FG', 'State Sales Qty ÷ FG National Sales Qty (shares sum to 1 across the FG’s states)'],
        ...categories.map((cat): [string, string] => ['State Cat ' + cat, 'National Cat ' + cat + ' Footprint × state share']),
      ]} />
      <p className="formula-callout">For an FG with several PM rows, footprint is summed across the matched rows and National Sales Qty is taken first-seen. FG codes where Category Final is NP are excluded.</p>
    </section>
  </>
}

const stateNames = [
  ['andaman and nico.in., andaman un nico.in., andaman', 'Andaman and Nico.In.'],
  ['andra pradesh, andhra pradesh, ap', 'Andra Pradesh'],
  ['arunachal pradesh', 'Arunachal Pradesh'], ['assam', 'Assam'], ['bihar', 'Bihar'], ['chandigarh', 'Chandigarh'],
  ['chhaattisgarh, chhattisgarh, chattisgarh', 'Chhaattisgarh'],
  ['dadra und nagar hav., dadra and nagar haveli, dadra', 'Dadra und Nagar Hav.'],
  ['daman und diu, daman and diu, daman', 'Daman und Diu'], ['delhi, new delhi', 'Delhi'],
  ['goa', 'Goa'], ['gujarat', 'Gujarat'], ['haryana', 'Haryana'], ['himachal pradesh, hp', 'Himachal Pradesh'],
  ['jammu und kashmir', 'Jammu und Kashmir'], ['jharkhand', 'Jharkhand'], ['karnataka', 'Karnataka'], ['kerala', 'Kerala'],
  ['ladakh', 'Ladakh'], ['madhya pradesh, mp', 'Madhya Pradesh'], ['maharashtra', 'Maharashtra'], ['manipur', 'Manipur'],
  ['megalaya, meghalaya', 'Megalaya'], ['mizoram', 'Mizoram'], ['nagaland', 'Nagaland'], ['orissa, odisha', 'Orissa'],
  ['pondicherry, puducherry', 'Pondicherry'], ['punjab', 'Punjab'], ['rajasthan', 'Rajasthan'], ['sikkim', 'Sikkim'],
  ['tamil nadu, tamilnadu, tn', 'Tamil Nadu'], ['telangana', 'Telangana'], ['tripura', 'Tripura'],
  ['uttar pradesh, up', 'Uttar Pradesh'], ['uttaranchal, uttarakhand', 'Uttaranchal'], ['west bengal, wb', 'West Bengal'],
]

function StateFootprintFields({ sheet, pivot = false }: { sheet: string; pivot?: boolean }) {
  return <>{categories.map(cat => {
    const title = 'Sum of Cat ' + cat + (pivot ? ' FP' : '')
    const national = 'National Cat ' + cat + ' Footprint'
    return <Field key={cat} title={title} description={'Cat ' + cat + ' footprint in MT for this state'} rows={[
      ['Uses', column(factorSheet, national, 'per FG')],
      ['Uses', salesColumn('State Sales Qty', 'per (FG, state)')],
      ['Uses', salesColumn('FG National Sales Qty', 'Σ of the FG’s state sales')],
      ['Output', column(sheet, title, '= Σ over all FG codes of (' + national + ' × State Sales Qty ÷ FG National Sales Qty)')],
    ]} />
  })}</>
}

export function StatewiseCategoryFormula() {
  return <>
    <Heading title="Sheet — Statewise Category">Footprint in MT per state, split into Cat I / Cat II / Cat III columns. Each row is one state.</Heading>
    <section className="formula-group">
      <Group label="ONE ROW PER STATE">Each FG’s national footprint is split by the state’s share of its sales, then summed across FG codes</Group>
      <Field title="Row Labels — State name" description="Each distinct state in the sales data for the selected financial year" rows={[
        ['Uses', salesColumn('State')], ['Groups by', <><strong>State</strong> · one row per canonical state · zero-footprint states excluded</>],
        ['Output', column(stateSheet, 'Row Labels', 'normalised to canonical name, sorted in fixed order')],
      ]} />
      <StateFootprintFields sheet={stateSheet} />
      <p className="formula-callout">State Sales Qty = SUM(sales_qty) GROUP BY (INV_MATERIALCODE, State) across all 4 quarters. FG National Sales Qty = Σ of that FG’s State Sales Qty across all states. State shares sum to 1, so the state rows reconcile to the national footprint (Grand Total).</p>
    </section>
    <section className="formula-group">
      <h3>State Name Normalisation</h3>
      <p>Raw state values from the sales file are mapped to canonical names used in the output.</p>
      <ReferenceTable label="State name normalisation" headers={['Raw Value(s) in Sales File', 'Canonical Name in Output']} rows={stateNames} />
    </section>
    <section className="formula-group">
      <h3>How states (row labels) are determined</h3>
      <p>Sales Files — state name from the State column, grouped by FG product code and state, summed across all 4 quarters.</p>
      <ol className="formula-callout sales-reference-steps">
        <li>Each unique state in the selected financial year’s sales data becomes a row.</li>
        <li>Raw state values are normalised, for example “maharashtra” → “Maharashtra”, “andhra pradesh” or “ap” → “Andra Pradesh”, and “odisha” → “Orissa”.</li>
        <li>States are sorted in a fixed canonical order (36 states), regardless of the sales data order.</li>
        <li>States with zero total footprint are excluded.</li>
        <li>A Grand Total row is added at the bottom.</li>
      </ol>
      <p className="formula-callout" data-tone="blue">Row Labels = distinct state names from sales data for the selected financial year, normalised and sorted in canonical order.</p>
    </section>
  </>
}

export function StateBreakdownFormula() {
  return <>
    <Heading title={'Sheet — ' + statePivotSheet}>Per-state sub-category breakdown: I &lt;0.9 / I 0.9–4.9 / I &gt;4.9 / II / III + Total FP. Same share-based logic as Statewise Category, split by Cat I sub-bucket.</Heading>
    <section className="formula-group">
      <Group label="ONE ROW PER STATE">Same share-based logic as Statewise Category, plus a Total FP column</Group>
      <StateFootprintFields sheet={statePivotSheet} pivot />
      <Field title="Sum of Total FP" description="Total footprint in MT for this state" rows={[
        ['Uses', 'The three Category I sub-buckets, Category II and Category III footprint for the state.'],
        ['Output', column(statePivotSheet, 'Sum of Total FP', '= I <0.9 FP + I 0.9–4.9 FP + I >4.9 FP + II FP + III FP')],
      ]} />
      <ReferenceTable label="State breakdown columns" headers={['Column', 'Calculation']} rows={[
        ...['I <0.9', 'I 0.9–4.9', 'I >4.9'].map(band => [band + ' FP', 'Σ (national ' + band + ' footprint per FG × state sales share)']),
        ['II FP', 'Σ (national Cat II footprint per FG × state sales share)'],
        ['III FP', 'Σ (national Cat III footprint per FG × state sales share)'],
        ['Total FP', 'Sum of the five footprint columns for that state'],
        ['Grand Total', 'Sum of each footprint column over the state rows'],
      ]} />
    </section>
  </>
}

export function PortalFormula() {
  return <>
    <Heading title={portalSheet}>State × 4 category type rows for EPR portal submission. Each state expands into Cat I rigid, Cat II flexible, Cat III MLP and Cat IV compostable.</Heading>
    <section className="formula-group">
      <Group label="4 ROWS PER STATE">Each state expands into 4 category-type rows; only the Post-Consumer Quantity column is filled</Group>
      <p className="formula-callout" data-tone="purple">Rigid Plastic (Cat – I) → state’s Cat I footprint (MT)</p>
      <p className="formula-callout" data-tone="blue">Flexible Plastics (Cat – II) → state’s Cat II footprint (MT)</p>
      <p className="formula-callout" data-tone="green">MLP (Cat – III) → state’s Cat III footprint (MT)</p>
      <p className="formula-callout">Compostable Plastics (Cat – IV) → always “–” (no Cat IV items in scope)</p>
    </section>
    <section className="formula-group">
      <Field title="Post Consumer Plastic Quantity (TPA)" description="The only data column populated — the state’s per-category footprint (MT ≡ TPA)" rows={[
        ['Uses', column(stateSheet, 'Sum of Cat I / II / III', 'per state')],
        ['Output', column(portalSheet, 'Post Consumer Qty (TPA)', '= the state’s Cat I / II / III footprint (share-based distribution)')],
      ]} />
      <Field title="Row structure" description="S.no. and State appear only on the first of each state’s 4 rows." rows={[
        ['S.no.', 'State sequence number · first row of each state only'],
        ['State', salesColumn('State')], ['Category Type', 'One of 4 fixed labels (Cat I / II / III / IV)'],
        ['Blank cols', 'Pre-Consumer Waste · all % Recycled · Export Qty · PCR Used · Variance — left blank, not derivable from input files'],
      ]} />
      <p className="formula-callout">A Total block is appended: per-category totals (Cat I / II / III), then a grand Total / Total row. The grand total equals the national footprint, since the state values are the share-based distribution.</p>
    </section>
  </>
}

export function FgWisePivotFormula() {
  return <>
    <Heading title={fgSheet}>Per FG code footprint, deduplicated and sorted by grand total descending.</Heading>
    <section className="formula-group">
      <Group label="ONE ROW PER FG">Deduplicated by INV_MATERIALCODE, sorted by Grand Total descending</Group>
      <Field title={fgCode} description="FG code" rows={[
        ['Uses', column('BOM', fgCode)], ['Output', column(fgSheet, fgCode)],
      ]} />
      <Field title={fgDescription} description="FG description" rows={[
        ['Uses', column('BOM', fgDescription)], ['Output', column(fgSheet, fgDescription)],
      ]} />
      <Field title="Sales" description="National sales qty for this FG" rows={[
        ['Uses', column('BOM', 'Sales')], ['Output', column(fgSheet, 'Sales', 'first-seen per FG (same figure on every PM row → NOT summed)')],
      ]} />
      <FgCategoryFields sheet={fgSheet} />
      <Field title="Grand Total" description="Combined plastic footprint for the FG" rows={[
        ['Uses', 'Cat I, Cat II and Cat III footprint for the FG.'],
        ['Output', column(fgSheet, 'Grand Total', '= Cat I + Cat II + Cat III · descending sort key')],
      ]} />
    </section>
  </>
}

export function SalesPivotFormula() {
  return <>
    <Heading title={salesPivotSheet}>Full SKU availability list with summary stats.</Heading>
    <section className="formula-group">
      <Group label="ONE ROW PER FG">FG availability list + a summary block (Available / Not Available / Total)</Group>
      <Field title={fgCode} description="FG code" rows={[
        ['Uses', column('BOM', fgCode)], ['Output', column(salesPivotSheet, fgCode)],
      ]} />
      <Field title="Sales Qty" description="National sales qty for this FG" rows={[
        ['Uses', salesColumn('Sales')],
        ['Output', column(salesPivotSheet, 'Sales Qty', 'first-seen per FG (NOT summed across PM rows)')],
      ]} />
      <Field title="Availability" description="Whether the FG produced any footprint" rows={[
        ['Uses', <><strong>matched</strong> · per BOM row</>],
        ['Output', column(salesPivotSheet, 'Availability', '“Available” if ANY BOM row for this FG had matched = true (Plastic, SKU Weight > 0, Sales ≠ 0, Category Final ≠ NP); else “Not Available”')],
      ]} />
      <Field title="Summary % (Available)" description="Right-side summary block" rows={[
        ['Uses', <><strong>Sales Qty</strong> · split by Availability</>],
        ['Output', <><strong>%</strong> · = SUM(Sales Qty of Available FGs) ÷ SUM(Sales Qty of all FGs) × 100</>],
      ]} />
    </section>
    <section className="formula-group">
      <h3>Match Rate &amp; Unmatched FG Codes</h3>
      <p>How the system decides whether an FG code is “matched” (has a calculated footprint) or “unmatched” (footprint = 0 MT).</p>
      <pre className="formula-callout" data-tone="green">{'matchRatePct = (matchedFGCodes ÷ totalUniqueFGCodes) × 100\nmatchedFGCodes = unique FG codes where ANY BOM row had matched = true\nunmatchedFGCodes = totalUniqueFGCodes − matchedFGCodes\ntotalUniqueFGCodes = matchedFGCodes + unmatchedFGCodes'}</pre>
      <Field title="Step 1 — Count all unique FG codes from Sales DB" description="" rows={[
        ['Source', <><strong>inv_material_code</strong> · column · Table = sales · File = {salesFile}</>],
        ['Filters', <><strong>financial_year</strong> = selected FY · All 4 quarters combined</>],
        ['Output', <><strong>totalUniqueFGCodes</strong> = COUNT(DISTINCT inv_material_code) — the universe of FG codes for this FY</>],
      ]} />
      <Field title="Step 2 — Filter through bom-lookup.csv (Divided Lookup File)" description="" rows={[
        ['Compare', <><strong>INV_MATERIALCODE + PACKINGMATERIALCODE</strong> · composite key · from Sales DB</>],
        ['Against', <><strong>INV_MATERIALCODE | PACKING_MATERIAL_CODE</strong> · File = backend/input/bom-lookup.csv</>],
        ['If pair not found', 'Row excluded from BOM entirely — the FG code still counts in totalUniqueFGCodes, but this row cannot qualify as matched.'],
        ['If pair found', 'Row enters BOM and proceeds to Step 3.'],
      ]} />
      <Field title="Step 3 — Look up Material Master" description="" rows={[
        ['Compare', <><strong>PACKINGMATERIALCODE</strong> · from Sales DB / BOM row</>],
        ['Against', <FormulaColumn name="Packaging Material Code" sheet="Material Master" file="Material Master.xlsx" />],
        ['Gets', <><strong>Plastic/Non Plastic</strong> · “Plastic” or “Non Plastic”</>],
        ['Gets', <><strong>Category</strong> · resolved to Category Final (I / II / III / NP)</>],
        ['Gets', <><strong>SKU Weight in g</strong> · packaging weight in grams</>],
        ['If PM not found', 'Row skipped — FG gets no weight, footprint = 0, matched = false.'],
      ]} />
      <Field title="Step 4 — Evaluate per-row matched flag (ALL 4 must be true)" description="" rows={[
        ['①', <> <strong>Plastic/Non Plastic = “Plastic”</strong> · Sheet = Material Master · File = Material Master.xlsx — NP category rows are “Non Plastic” → matched = false</>],
        ['②', <><strong>SUM(sales_qty) ≠ 0</strong> · Table = sales · File = {salesFile} — zero net sales → matched = false</>],
        ['③', <><strong>SKU Weight in g &gt; 0</strong> · Sheet = Material Master · File = Material Master.xlsx — zero weight → matched = false</>],
        ['④', <><strong>Category Final ≠ NP</strong> — NP → matched = false</>],
      ]} />
      <ReferenceTable label="Sales Pivot availability summary" headers={['Availability', 'Sales Qty', '%', 'No. of FG Code']} rows={[
        ['Available', 'SUM of national sales qty for available FGs', 'Available Sales Qty ÷ Total Sales Qty × 100', 'Matched FG codes'],
        ['Not Available', 'SUM of national sales qty for unavailable FGs', 'Unavailable Sales Qty ÷ Total Sales Qty × 100', 'Unmatched FG codes'],
        ['Total', 'SUM of national sales qty for all FGs', '100% when Total Sales Qty is nonzero', 'Total unique FG codes'],
      ]} />
    </section>
  </>
}
