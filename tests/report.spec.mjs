import { expect, test } from '@playwright/test'

test('report uses database data across both workbook views', async ({ page }) => {
  test.setTimeout(70000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#upload')
  const sidebar = page.locator('.dashboard-sidebar')
  await sidebar.getByRole('link', { name: 'Report', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Report', exact: true })).toBeVisible()
  const sources = page.getByRole('radiogroup', { name: 'Report source' })
  await expect(sources.getByRole('radio', { name: 'Sales' })).toBeChecked()
  const salesKpis = page.getByRole('group', { name: 'Sales KPIs' })
  await expect(salesKpis.locator('dt')).toHaveCount(4)
  await expect(salesKpis.locator('dd').nth(2)).toHaveText('0')
  await expect(salesKpis.locator('dd').nth(3)).toHaveText('673')
  await expect(page.getByRole('table', { name: 'BOM', exact: true }).locator('tbody tr')).toHaveCount(50)
  const exportButton = page.getByRole('button', { name: 'Download report Excel' })
  await expect(page.locator('.report-sheet-heading').getByRole('button', { name: 'Download report Excel' })).toBeVisible()
  const searchBox = await page.getByRole('searchbox', { name: 'Search report sheet' }).boundingBox()
  const exportBox = await exportButton.boundingBox()
  expect(exportBox.x).toBeGreaterThan(searchBox.x + searchBox.width)
  await page.getByRole('button', { name: 'Next report page' }).click()
  await expect(page.getByText(/51–100 of/)).toBeVisible()
  const expected = {
    sales: ['BOM', 'Category wise', 'Statewise Category', 'State Wise-Cat Breakdown Pivot',
      'Sales Wise- PIL (Portal) Format', 'FG wise Pivot', 'Sales Pivot'],
    procured: ['GRN Dump', 'Category level', 'Vendor wise'],
  }
  for (const [kind, names] of Object.entries(expected)) {
    const overview = await page.request.get('/api/reports/' + kind)
    expect(overview.ok()).toBe(true)
    const { summary, sheets } = await overview.json()
    expect(summary.fy).toMatch(/^FY /)
    expect(sheets.map(sheet => sheet.name)).toEqual(names)
    for (const sheet of sheets) {
      const response = await page.request.get(`/api/reports/${kind}/${sheet.id}`)
      expect(response.ok(), sheet.name).toBe(true)
      const data = await response.json()
      expect(data.total, sheet.name).toBeGreaterThan(0)
      expect(data.rows[0]).toHaveLength(data.columns.length)
    }
  }
  await expect(page.getByRole('radio', { name: 'FG Factor Calculation' })).toHaveCount(0)
  for (const tab of ['Category wise', 'Statewise Category']) {
    await page.getByRole('radio', { name: tab, exact: true }).click()
    const table = page.getByRole('table', { name: tab, exact: true })
    await expect(table.locator('tbody tr:first-child td').first()).toHaveCSS('text-align', 'left')
    await expect(table.locator('tbody tr:first-child td').nth(1)).toHaveCSS('text-align', tab === 'Category wise' ? 'center' : 'right')
    if (tab === 'Category wise') {
      await expect(table.getByRole('columnheader', { name: '% of Total' })).toBeVisible()
      await expect(table.getByRole('row', { name: /Grand Total/ })).toContainText('100%')
    }
  }
  await page.getByRole('radio', { name: 'Sales Pivot', exact: true }).click()
  await expect(page.locator('.report-availability dt')).toHaveText(['Available', 'Not Available', 'Total Sales Quantity'])
  await expect(page.locator('.report-availability')).toContainText('98.86%')
  await sources.getByRole('radio', { name: 'Procured' }).click()
  await expect(page.getByRole('group', { name: 'Procured KPIs' }).locator('dt')).toHaveCount(5)
  await expect(page.getByRole('table', { name: 'GRN Dump', exact: true })).toBeVisible()
  await expect(page.getByText(/Excel-only source columns/)).toHaveCount(0)
  await page.getByRole('radio', { name: 'Category level', exact: true }).click()
  const categories = page.getByRole('table', { name: 'Category level', exact: true })
  await expect(categories.locator('tbody tr:first-child td').first()).toHaveCSS('text-align', 'left')
  await expect(categories.locator('tbody tr:first-child td').nth(1)).toHaveCSS('text-align', 'center')
  await expect(categories.getByRole('columnheader', { name: '% of Total' })).toBeVisible()
  await expect(categories.getByRole('row', { name: /Grand Total/ })).toContainText('100%')
  await page.getByRole('radio', { name: 'Vendor wise', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Vendor wise', exact: true })).toBeVisible()
  await sources.getByRole('radio', { name: 'Sales' }).click()
  await expect(page.getByRole('table', { name: 'Sales Pivot', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 850 })
  await expect(page.locator('.mobile-dock').getByRole('link', { name: 'Report', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('Formula opens the reference for the selected report source', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#report')
  const formula = page.getByRole('button', { name: 'Formula', exact: true })
  await formula.click()
  await expect(page.getByRole('heading', { name: 'Material Master (.xlsx)', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Packaging Material Code', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Packaging Material Code', exact: true })).toHaveCSS('font-size', '16px')
  await expect(page.locator('.formula-section-heading p').first()).toHaveCSS('font-size', '14px')
  const salesSections = page.getByRole('group', { name: 'Sales input sections' })
  await salesSections.getByRole('button', { name: 'Sales Files' }).click()
  await expect(page.getByRole('heading', { name: 'SalesQty', exact: true })).toBeVisible()
  await salesSections.getByRole('button', { name: 'Divided Lookup File' }).click()
  await expect(page.getByRole('heading', { name: 'divided', exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Output', exact: true }).click()
  const salesOutput = page.getByRole('region', { name: 'Sales output reference' })
  await expect(salesOutput.getByRole('heading', { name: 'BOM (Bill of Materials)', exact: true })).toBeVisible()
  await expect(salesOutput.getByRole('heading', { name: 'Footprint Formula', exact: true })).toBeVisible()
  await expect(salesOutput.getByRole('region', { name: 'BOM grouping columns' }).locator('tbody tr')).toHaveCount(7)
  const outputSections = page.getByRole('group', { name: 'Sales output sections' })
  await expect(outputSections.getByRole('button')).toHaveCount(8)
  for (const [section, heading] of [
    ['Category wise', '2) Category % share'],
    ['FG Factor Calculation', 'How footprint is distributed to states'],
    ['Statewise Category', 'State Name Normalisation'],
    ['State Wise-Cat Breakdown Pivot', 'Sum of Total FP'],
    ['Sales Wise- PIL (Portal) Format', 'Post Consumer Plastic Quantity (TPA)'],
    ['FG wise Pivot', 'Grand Total'],
    ['Sales Pivot', 'Match Rate & Unmatched FG Codes'],
  ]) {
    const button = outputSections.getByRole('button', { name: section, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(salesOutput.getByRole('heading', { name: heading, exact: true })).toBeVisible()
  }
  await page.getByRole('radio', { name: 'Procured' }).click()
  await expect(page.getByRole('heading', { name: 'GRN Input Columns', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PM CATEGORY', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PM CATEGORY', exact: true })).toHaveCSS('font-size', '16px')
  await page.getByRole('radio', { name: 'Output', exact: true }).click()
  await expect(page.getByText('Plastic Qty (MT) = GR Qty ÷ 1,000')).toBeVisible()
  await expect(page.getByRole('heading', { name: '6) Vendor wise (Summary Sheet)', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 850 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await formula.click()
  await expect(page.getByRole('heading', { name: 'Procured Overview' })).toBeVisible()
})
