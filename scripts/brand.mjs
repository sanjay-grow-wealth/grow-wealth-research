// Optional web asset build. The client's master stays unchanged. Deployment uses
// the checked-in renditions and never has to run Chromium or load the master.
import { chromium } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
const original = await readFile('branding/client-logo.webp')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const page = await browser.newPage()
  const files = await page.evaluate(async (src) => {
    const logo = new Image()
    logo.src = src
    await logo.decode()
    if (logo.width !== 1536 || logo.height !== 512)
      throw Error('Update the view boxes for the new logo geometry before exporting.')
    const canvas = (w, h) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      return c
    }
    const master = canvas(logo.width, logo.height)
    const ctx = master.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(logo, 0, 0)
    const web = {}
    for (const night of [false, true]) {
      const frame = ctx.getImageData(0, 0, logo.width, logo.height)
      // Render the black matte as transparent. Use a separate contrast treatment
      // for the small navy baseline and the wordmark on dark surfaces.
      const p = frame.data
      for (let n = 0; n < p.length; n += 4) {
        const x = (n / 4) % frame.width
        const y = Math.floor(n / 4 / frame.width)
        const max = Math.max(p[n], p[n + 1], p[n + 2])
        const baseline = y >= 451 && x < 1425
        const text = y >= 354 && y < 451
        const threshold = baseline ? 38 : text && x < 654 ? 76 : 95
        const alpha = Math.min(1, Math.max(0, (max - 10) / (threshold - 10)))
        p[n + 3] = 255 * alpha
        if (max <= 10) continue
        if (baseline) {
          p.set(night ? [222, 233, 254] : [24, 39, 65], n)
        } else {
          for (let ch = 0; ch < 3; ch++) {
            const v = p[n + ch] * Math.max(1, threshold / max)
            const lift = text && x < 654 ? 1.9 : 1.16
            p[n + ch] = night ? v * lift + (text && x < 654 ? 25 : 8) : v
          }
        }
      }
      const layer = canvas(frame.width, frame.height)
      layer.getContext('2d').putImageData(frame, 0, 0)
      function render(file, w, h, symbol = false) {
        const out = canvas(w, h)
        const c = out.getContext('2d')
        c.imageSmoothingQuality = 'high'
        if (symbol) {
          // A square favicon needs the rising bars instead of miniature type.
          c.fillStyle = '#ffffff'
          c.beginPath()
          c.roundRect(0, 0, w, h, file.includes('apple') ? 0 : w * 0.21)
          c.fill()
          c.drawImage(layer, 310, 0, 907, 347, w * 0.03, h * 0.31, w * 0.94, h * 0.36)
        } else c.drawImage(layer, 0, 0, w, h)
        web[file] = out.toDataURL(file.endsWith('.webp') ? 'image/webp' : 'image/png', 0.94).split(',')[1]
      }
      render(night ? 'public/brand/night.webp' : 'public/brand/day.webp', 660, 220)
      if (night) render('public/brand/night.png', 504, 168)
      if (!night) {
        render('app/icon.png', 64, 64, true)
        render('app/apple-icon.png', 180, 180, true)
        render('public/brand/mark.png', 192, 192, true)
      }
    }
    return web
  }, 'data:image/webp;base64,' + original.toString('base64'))
  for (const [name, image] of Object.entries(files)) await writeFile(name, Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
