import { chromium } from '@playwright/test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { totp } from '../lib/server/security.mjs'
import { sections, menuCustomer } from '../lib/catalog.mjs'
const base = process.env.APP_URL
assert.ok(
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base) && process.env.GWR_TEST_LOCAL === 'yes',
  'Use disposable local data only.',
)
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const ctx = await browser.newContext({ baseURL: base, viewport: { width: 1440, height: 960 } })
const page = await ctx.newPage()
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const issues = []
let checks = 0,
  scans = 0
page.on('pageerror', (error) => issues.push(['error', error.message.slice(0, 140)]))
page.on('console', (log) => {
  if (log.type() === 'error') issues.push(['console', log.text().slice(0, 170)])
})
page.setDefaultTimeout(8000)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const shot = async (name) => {
  if (process.env.GWR_SCREENSHOTS)
    await page.screenshot({ path: process.env.GWR_SCREENSHOTS + '/' + name + '.png' })
}
async function logoCheck(area, appearance) {
  const element = page.locator(area + ' .brand')
  assert.equal(await element.getAttribute('href'), '/')
  assert.equal(await element.getAttribute('aria-label'), 'Grow Wealth Research home')
  const rendition = await element.locator('.brandArt').evaluate(async (el) => {
    const img = new Image()
    img.src = getComputedStyle(el).backgroundImage.split('"')[1]
    await img.decode()
    const rect = el.getBoundingClientRect()
    return [new URL(img.src).pathname, img.naturalWidth, rect.width, rect.height]
  })
  assert.equal(rendition[0], '/brand/' + appearance + '.webp')
  assert.equal(rendition[1], 660)
  assert(rendition[2] >= 130 && rendition[3] >= 42)
  assert(Math.abs(rendition[2] / rendition[3] - 3) < 0.01)
}
async function scan(name) {
  await page.evaluate(axe)
  const results = await page.evaluate(async () => {
    const o = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'wcag2aaa'] },
    })
    return o.violations.map((i) => [
      i.id,
      i.nodes.length,
      i.nodes[0]?.target.join(' '),
      i.nodes[0]?.failureSummary.slice(-130),
    ])
  })
  scans++
  if (results.length) issues.push([name, ...results])
}
async function width(w) {
  await page.setViewportSize({ width: w, height: w > 850 ? 960 : 845 })
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (extra > 1) issues.push([page.url(), w, extra + 'px overflow'])
  checks++
}
async function goto(url, admin = false) {
  const res = await page.goto(url, { waitUntil: 'load' })
  assert.equal(res.status(), 200, url)
  if (admin) await page.locator('.deskMain').waitFor()
  await page.locator('#main').first().waitFor()
}
const mark = String(Date.now())
try {
  await goto('/')
  await page.getByRole('dialog').waitFor()
  await scan('notice')
  await btn('I understand').click()
  await page.locator('.marketIntro').waitFor({ state: 'hidden' })
  await logoCheck('header', 'day')
  await logoCheck('footer', 'day')
  for (const icon of ['/icon.png', '/apple-icon.png', '/brand/mark.png']) {
    const result = await ctx.request.get(base + icon)
    assert.equal(result.headers()['content-type'], 'image/png')
  }
  await shot('home')
  await scan('home')
  await width(390)
  await shot('phone')
  await btn('Open menu').click()
  await page.keyboard.press('Escape')
  await btn('Use dark mode').click()
  await logoCheck('header', 'night')
  await logoCheck('footer', 'night')
  await shot('night')
  await scan('night')
  await page.locator('.marketIntro').waitFor({ state: 'hidden' })
  await btn('Use light mode').click()
  await page.getByRole('button', { name: 'Free consultation', exact: true }).first().click()
  const dlg = page.getByRole('dialog')
  await dlg.locator('[name=name]').fill('UI Check')
  await dlg.locator('[name=phone]').fill('96' + mark.slice(-8))
  await dlg.locator('[name=email]').fill('crm' + mark + '@example.test')
  await dlg.locator('[name=agree]').check()
  await dlg.getByText('Request callback', { exact: true }).click()
  await dlg.getByText(/Enquiry saved/).waitFor()
  await page.keyboard.press('Escape')
  for (const path of [
    '/',
    '/pricing',
    '/services',
    '/about',
    '/contact',
    '/faqs',
    '/compliance',
    '/terms',
    '/privacy',
    '/refund',
    '/accessibility',
    '/signup',
    '/login',
  ]) {
    await goto(path)
    for (const w of [320, 375, 768, 1024, 1440]) await width(w)
    if (['/pricing', '/contact', '/compliance', '/login'].includes(path)) await scan(path)
  }
  console.log('Public routes checked', checks, JSON.stringify(issues).slice(0, 1600))
  await goto('/pricing')
  await width(375)
  await btn('Pay Now · Test').click()
  await shot('pay')
  await scan('plan popup')
  await dlg.getByText('Try test checkout').click()
  await page.waitForURL(/signup/)
  await dlg.waitFor({ state: 'hidden' })
  const fill = (name, v) =>
    page
      .locator('[name=' + name + ']')
      .first()
      .fill(v)
  await fill('name', 'Customer Example')
  await fill('email', 'customer' + mark + '@example.test')
  await fill('phone', '97' + mark.slice(-8))
  await fill('password', 'CustomerDemo' + mark)
  await page.locator('[name=agree]').check()
  await btn('Create account').click()
  await page.waitForURL(/onboarding/)
  await page.locator('[name=agree]').check()
  await btn('Continue to test payment').click()
  await btn('Failure').click()
  await btn('Try again').click()
  await btn('Pending').click()
  await btn('Simulate success').click()
  await page.getByText('Test payment successful').waitFor()
  await page.getByText('View test transactions').click()
  await btn('Invoice').click()
  const download = page.waitForEvent('download')
  await btn('Download test receipt').click()
  const receipt = await download
  assert.match(receipt.suggestedFilename(), /\.pdf$/i)
  const { PDFDocument, PDFName } = await import('pdf-lib')
  const pdf = await PDFDocument.load(readFileSync(await receipt.path()))
  assert.equal(pdf.getAuthor(), 'Grow Wealth Research')
  for (const p of pdf.getPages()) {
    const graphics = p.node.Resources().lookup(PDFName.of('XObject'))
    assert(graphics.keys().some((k) => k.toString().startsWith('/Image-')))
  }
  if (process.env.GWR_SCREENSHOTS)
    await receipt.saveAs(process.env.GWR_SCREENSHOTS + '/receipt.pdf')
  await page.keyboard.press('Escape')
  for (const key in menuCustomer) {
    await goto('/customer/' + key, true)
    await width(320)
    await width(1366)
  }
  await logoCheck('.workspace', 'night')
  await scan('customer')
  await btn('Sign out').click()
  await page.waitForURL(base + '/')
  await goto('/login')
  await fill('email', process.env.ADMIN_EMAIL)
  await fill('password', process.env.GWR_TEST_PASSWORD)
  await page.locator('summary').first().click()
  await fill('otp', totp(process.env.ADMIN_EMAIL).generate({ timestamp: Date.now() + 30000 }))
  await page.locator('form [type=submit]').click()
  await page.waitForURL(/admin/)
  await page.locator('.deskMain').waitFor()
  await logoCheck('.workspace', 'night')
  await shot('admin')
  await scan('admin')
  await btn('Desk notifications').click()
  await dlg.waitFor()
  await page.keyboard.press('Escape')
  await btn('Use dark mode').click()
  await scan('admin dark')
  await btn('Use light mode').click()
  for (const key in sections) {
    await goto('/admin/' + key, true)
    await width(320)
    await width(768)
    await width(1366)
    if (['settings', 'leads', 'plans', 'calls'].includes(key)) await scan('admin ' + key)
    if (key === 'leads') {
      await btn('Assign leads').click()
      await dlg.getByText('Find leads').waitFor()
      await page.keyboard.press('Escape')
      const event = page.waitForEvent('download')
      await btn('XLSX').click()
      assert.match((await event).suggestedFilename(), /xlsx$/)
    }
    if (key === 'plans') {
      const down = page.waitForEvent('download')
      await btn('Download prices').click()
      const csv = readFileSync(await (await down).path(), 'utf8')
      assert(csv.startsWith('id,monthly'))
      await btn('Import prices').click()
      await page
        .locator('[name=sheet]')
        .setInputFiles({ name: 'pricing.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
      await page.locator('[name=confirm]').check()
      await btn('Publish prices').click()
      await dlg.waitFor({ state: 'hidden' })
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto('/')
  assert.equal(await page.locator('.marketIntro').isVisible(), false)
  console.log(
    'Width checks',
    checks,
    'axe scans',
    scans,
    'issues',
    JSON.stringify(issues).slice(0, 5300),
  )
  assert.equal(issues.length, 0)
} catch (e) {
  console.error('During', page.url(), JSON.stringify(issues).slice(0, 2100))
  console.error('Visible alert', await page.locator('[role=alert]').allTextContents())
  await shot('fail')
  throw e
} finally {
  await browser.close()
}
