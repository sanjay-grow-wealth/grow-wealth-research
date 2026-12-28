import { chromium } from '@playwright/test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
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
// Record every opening, including dialogs that disappear before the first assertion.
await page.addInitScript(() => {
  if (location.pathname !== '/') return
  window.homeDialogs = []
  new MutationObserver((changes) => {
    for (const { target, oldValue } of changes) {
      if (target.tagName === 'DIALOG' && oldValue === null)
        window.homeDialogs.push(target.getAttribute('aria-label'))
    }
  }).observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
    attributeOldValue: true,
  })
})
async function checkArrival(expectNotice) {
  if (expectNotice) await btn('I understand').waitFor()
  assert.deepEqual(
    await page.evaluate(() => window.homeDialogs),
    expectNotice ? ['Important risk notice'] : [],
  )
  assert.equal(await page.evaluate(() => sessionStorage.getItem('gwr-intro')), null)
}
assert.equal(process.env.RAZORPAY_KEY_ID, 'rzp_test_LocalOnly')
let opens = 0
await page.exposeFunction('checkoutFixture', async (options) => {
  assert.equal(options.key, 'rzp_test_LocalOnly')
  assert.equal(options.currency, 'INR')
  assert(options.amount > 100)
  assert(options.prefill.email.endsWith('@example.test'))
  if (++opens === 1) return null
  const order = options.order_id,
    id = 'pay_' + order.slice(6)
  if (opens === 2) {
    const body = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id,
            order_id: order,
            currency: 'INR',
            amount: options.amount,
            status: 'failed',
            captured: false,
          },
        },
      },
    })
    const signature = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(body)
      .digest('hex')
    assert.equal(
      (
        await fetch(base + '/api/razorpay/webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature },
          body,
        })
      ).status,
      200,
    )
    return 'failed'
  }
  return {
    razorpay_order_id: order,
    razorpay_payment_id: id,
    razorpay_signature: createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(order + '|' + id)
      .digest('hex'),
  }
})
await page.route('https://checkout.razorpay.com/v1/checkout.js', (route) =>
  route.fulfill({
    contentType: 'application/javascript',
    body: 'window.Razorpay=class {constructor(opts){this.opts=opts} on(event,cb){this.failed=cb} close(){} async open(){const r=await window.checkoutFixture(JSON.parse(JSON.stringify(this.opts))); if(!r)this.opts.modal.ondismiss();else if(r==="failed")this.failed();else this.opts.handler(r)}}',
  }),
)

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
  await checkArrival(true)
  await shot('notice')
  await scan('notice')
  await btn('I understand').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await logoCheck('header', 'day')
  await logoCheck('footer', 'day')
  for (const icon of ['/icon.png', '/apple-icon.png', '/brand/mark.png']) {
    const result = await ctx.request.get(base + icon)
    assert.equal(result.headers()['content-type'], 'image/png')
  }
  await shot('home')
  await scan('home')
  assert.equal(await page.locator('#faqs input').count(), 0)
  await page.locator('.faqSpace').scrollIntoViewIfNeeded()
  await page.locator('#faqs input').fill('renew')
  await page.getByText('Can I renew or switch plans?').click()
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await width(390)
  await shot('phone')
  await btn('Open menu').click()
  await page.keyboard.press('Escape')
  await btn('Use dark mode').click()
  await logoCheck('header', 'night')
  await logoCheck('footer', 'night')
  await shot('night')
  await scan('night')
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
  await btn('Pay Now').click()
  await shot('pay')
  await scan('plan popup')
  await dlg.getByText('Create account and continue').click()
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
  await width(320)
  await scan('checkout review')
  await shot('review')
  const payButton = page.getByRole('button', { name: /^Pay ₹/ })
  await payButton.click()
  await page.getByText('Checkout closed.', { exact: false }).waitFor()
  await page.reload()
  await btn('Resume payment').click()
  await page.getByRole('heading', { name: 'Payment failed' }).waitFor()
  await btn('Review and retry').click()
  await page.locator('[name=agree]').check()
  await payButton.click()
  await page.getByText('Payment confirmed', { exact: true }).waitFor()
  await scan('confirmation')
  await shot('success')
  await page.reload()
  await page.getByText('Payment confirmed', { exact: true }).waitFor()
  await page.getByText('View orders and receipts').click()
  await btn('Receipt').click()
  const download = page.waitForEvent('download')
  await btn('Download receipt').click()
  const receipt = await download
  assert.match(receipt.suggestedFilename(), /\.pdf$/i)
  const { PDFDocument, PDFName } = await import('pdf-lib')
  const pdf = await PDFDocument.load(readFileSync(await receipt.path()))
  assert.equal(pdf.getAuthor(), 'Grow Wealth Research')
  for (const p of pdf.getPages()) {
    const graphics = p.node.Resources().lookup(PDFName.of('XObject'))
    assert(graphics.keys().some((k) => k.toString().startsWith('/Image-')))
  }
  if (process.env.GWR_SCREENSHOTS) await receipt.saveAs(process.env.GWR_SCREENSHOTS + '/receipt.pdf')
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
  await goto('/pricing')
  await btn('Pay Now').click()
  await dlg.getByText('Sign in to continue').click()
  await page.waitForURL(/login/)
  await fill('email', 'customer' + mark + '@example.test')
  await fill('password', 'CustomerDemo' + mark)
  await page.locator('form [type=submit]').click()
  await page.waitForURL(/onboarding/)
  await page.locator('[name=agree]').check()
  await payButton.click()
  await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor()
  await goto('/customer/subscriptions', true)
  await page.getByText('Scheduled', { exact: true }).waitFor()
  await scan('renewal')
  await btn('View receipt').click()
  await btn('Request refund').click()
  await btn('Send request').click()
  await dlg.waitFor({ state: 'hidden' })
  await btn('Sign out').click()
  await page.waitForURL(base + '/')
  await goto('/login')
  await fill('email', process.env.ADMIN_EMAIL)
  await fill('password', process.env.GWR_TEST_PASSWORD)
  assert.equal(await page.locator('input[name=otp]').count(), 0)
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
    if (key === 'kyc') continue
    await goto('/admin/' + key, true)
    await width(320)
    await width(768)
    await width(1366)
    if (['settings', 'leads', 'plans', 'calls'].includes(key)) await scan('admin ' + key)
    if (key === 'payments') {
      await btn('Record reference').click()
      await dlg.getByRole('heading', { name: 'Record an external reference' }).waitFor()
      await width(320)
      await scan('finance form')
      await page.keyboard.press('Escape')
      await btn('Receipt').click()
      await btn('Refund via Razorpay').click()
      await btn('Confirm refund').click()
      await dlg.waitFor({ state: 'hidden' })
      await btn('Receipt').click()
      await btn('Check status').click()
      await dlg
        .getByText(/Refunded/)
        .first()
        .waitFor()
      await page.keyboard.press('Escape')
    }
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
  await ctx.clearCookies()
  await page.evaluate(() => sessionStorage.clear())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto('/')
  await checkArrival(true)
  await btn('I understand').click()
  await page.evaluate(() => sessionStorage.clear())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await width(390)
  await goto('/')
  await checkArrival(true)
  await btn('I understand').click()
  await Promise.all([page.waitForResponse('**/api/desk'), page.reload()])
  await page.locator('#main').waitFor()
  await btn('Open menu').click()
  await checkArrival(false)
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
