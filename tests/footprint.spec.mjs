import { expect, test } from '@playwright/test'

test('footprint dashboard keeps filters, chart and map interactions across screen sizes', async ({ page }) => {
  test.setTimeout(60000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/dashboard#dashboard')
  const cards = page.locator('.fp-metric')
  await expect(cards).toHaveCount(5, { timeout: 20000 })
  await expect(page.locator('.fp-pair canvas')).toHaveCount(2)
  await page.locator('.pc-item').first().click()
  await expect(page.locator('.pc dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  const firstDot = page.locator('.im-dot').first()
  await firstDot.click()
  await page.mouse.move(0, 0)
  await expect(page.locator('.im-pop')).toBeVisible()
  await page.getByRole('combobox', { name: 'State' }).click()
  await page.getByRole('option', { name: 'Maharashtra', exact: true }).click()
  await page.getByRole('button', { name: 'Apply Filters' }).click()
  await expect(page.locator('.im-dot')).toHaveCount(1)
  await page.locator('.fp-material').getByText('Non-Ferrous', { exact: true }).click()
  await expect(cards).toHaveCount(1)
  await page.locator('.fp-toolbar').getByText('Reset').click()
  await expect(cards).toHaveCount(5)
  for (const width of [1440, 1280, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(await cards.locator('strong').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1))).toBe(true)
  }
})

test('mobile navigation reaches upcoming sections and directory without clipping', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/#upload')
  const dock=page.locator('.mobile-dock')
  await expect(page.getByRole('heading',{name:'Upcoming'})).toBeVisible()
  for(const label of ['Dashboard','Plastic Packaging Consumption']){
    await dock.getByRole('button',{name:'Plastic Packaging'}).click()
    await dock.locator('.dock-choices').getByText(label,{exact:true}).click()
    await expect(page.getByRole('heading',{name:'Upcoming'})).toBeVisible()
  }
  await dock.getByText('Users',{exact:true}).click()
  await expect(page.locator('.identity').first()).toBeVisible()
  for(const width of [320,390,760]){
    await page.setViewportSize({width,height:844})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await dock.getByRole('link',{name:'Dashboard',exact:true}).click()
  const search=page.getByRole('searchbox',{name:'Search dashboard'})
  await search.focus({timeout:15000})
  await expect(search).toHaveCSS('outline-style','none')
  await expect(page.locator('.fp-metric .kpi-count').first()).toHaveText(/\d/)
})
