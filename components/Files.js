import { brand, day, date, money, tax, disclaimer, LIVE, inGateway, isGateway } from '../lib/catalog.mjs'

function download(blob, name) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function safe(value) {
  const s = String(value ?? '')
  return /^\s*[-+=@]/.test(s) ? "'" + s : s
}
export async function sheet(rows, name, format = 'csv') {
  const matrix = rows.map((r) => r.map(safe))
  if (format === 'csv') {
    const Papa = (await import('papaparse')).default
    download(
      new Blob(['\ufeff', Papa.unparse(matrix)], { type: 'text/csv;charset=utf-8' }),
      name + '.csv',
    )
  } else {
    const Excel = (await import('exceljs/dist/exceljs.min.js')).default
    const file = new Excel.Workbook(),
      page = file.addWorksheet('Desk export')
    page.addRows(matrix)
    page.columns.forEach((c) => (c.width = 25))
    page.getRow(1).font = { bold: true }
    page.views = [{ state: 'frozen', ySplit: 1 }]
    download(
      new Blob([await file.xlsx.writeBuffer()], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      name + '.xlsx',
    )
  }
}
export async function leadsFile(file) {
  if (!file || file.size > 1024 * 1024) throw Error('Choose a CSV or XLSX file of up to 1 MB.')
  let rows = []
  if (/\.xlsx$/i.test(file.name)) {
    const Excel = (await import('exceljs/dist/exceljs.min.js')).default
    const book = new Excel.Workbook()
    await book.xlsx.load(await file.arrayBuffer())
    book.worksheets[0].eachRow((row) =>
      rows.push(Array.from({ length: 12 }, (_, i) => row.getCell(i + 1).text)),
    )
  } else if (/\.csv$/i.test(file.name)) {
    const Papa = (await import('papaparse')).default
    rows = Papa.parse(await file.text(), { skipEmptyLines: 'greedy' }).data
  } else throw Error('Please select a CSV or XLSX file.')
  const columns = (rows.shift() || []).map((t) =>
    String(t)
      .toLowerCase()
      .trim()
      .replace(/^mobile$/, 'phone'),
  )
  if (!columns.includes('name') || !columns.includes('phone') || !rows.length || rows.length > 500)
    throw Error('Use the template columns with name and phone. Import 1–500 rows at a time.')
  return rows.map((row) =>
    Object.fromEntries(
      ['name', 'email', 'phone', 'city', 'service', 'campaign'].map((k) => [
        k,
        String(row[columns.indexOf(k)] ?? '').trim(),
      ]),
    ),
  )
}
export async function pdf(name, title, sections) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setAuthor(brand)
  doc.setTitle(title)
  // Keep the text header as a fallback if a cached document outlives the logo.
  let logo
  try {
    const res = await fetch('/brand/night.png', { cache: 'force-cache' })
    if (res.ok) logo = await doc.embedPng(await res.arrayBuffer())
  } catch {}
  const clean = (t) =>
    String(t)
      .replaceAll('₹', 'INR ')
      .replace(/[—–]/g, '-')
      .replace(/[·•]/g, ' / ')
      .replace(/[^\x20-\x7e]/g, ' ')
  let page, y
  function line(t, size = 11, f = font, x = 46, color = rgb(0.08, 0.15, 0.28)) {
    page.drawText(clean(t), { x, y, size, font: f, color })
    y -= size * 1.55
  }
  function next() {
    page = doc.addPage([595, 842])
    page.drawRectangle({ x: 0, y: 762, width: 595, height: 80, color: rgb(0.075, 0.15, 0.33) })
    if (logo) {
      page.drawImage(logo, { x: 45, y: 774, width: 168, height: 56 })
      y = 806
      line('RESEARCH DESK', 12, bold, 440, rgb(1, 1, 1))
      line(day(), 10, font, 440, rgb(0.8, 0.89, 1))
    } else {
      y = 797
      line(brand, 19, bold, 46, rgb(1, 1, 1))
    }
    y = 32
    line(
      day() +
        (title.startsWith('Preview receipt')
          ? '    |    SANDBOX RECEIPT    |    Page '
          : title.startsWith('Payment receipt')
            ? '    |    PAYMENT RECEIPT    |    Page '
            : '    |    INTERNAL COPY    |    Access controlled    |    Page ') +
        doc.getPageCount(),
      9,
    )
    y = 715
    line(title, 19, bold)
    y -= 10
  }
  next()
  for (const part of sections) {
    if (y < 135) next()
    for (const [i, v] of part.entries()) {
      const f = i ? font : bold,
        size = i ? 11 : 13
      let str = clean(v).trim()
      while (str) {
        if (y < 67) next()
        let n = Math.min(120, str.length)
        while (f.widthOfTextAtSize(str.slice(0, n), size) > 496) n--
        if (n < str.length && str.lastIndexOf(' ', n) > n / 2) n = str.lastIndexOf(' ', n)
        line(str.slice(0, n), size, f)
        str = str.slice(n).trim()
      }
    }
    y -= 14
  }
  download(new Blob([await doc.save()], { type: 'application/pdf' }), name + '.pdf')
}
export function invoice(o, s, config) {
  const live = inGateway(o, LIVE)
  config = o.issuer || config
  return pdf(o.invoice, (live ? 'Payment receipt   /   ' : 'Preview receipt   /   ') + o.invoice, [
    [
      'Issued by ' + brand + ' / ' + config.proprietor,
      config.address,
      config.email + '  |  ' + config.phone,
      config.registration,
    ],
    [
      'Prepared for ' + o.customer,
      'Account ' + o.uid + '   /   ' + date(o.paidAt, true) + ' IST',
      'Order ' +
        o.id +
        '   /   ' +
        (isGateway(o.gateway) ? o.mode.replace(/ test$/i, '') : 'Archived') +
        '   /   ' +
        (isGateway(o.gateway) ? o.ref : '—'),
      'Payment reference ' + (o.providerPayment || '—'),
    ],
    [
      o.label,
      o.months +
        '-month term   /   ' +
        (s?.start && s?.end
          ? date(s.start) + ' to ' + date(s.end)
          : o.needsReview
            ? 'No subscription granted.'
            : 'Archived order.'),
      'Terms v' + o.consent.terms + ' accepted ' + date(o.consent.at, true) + ' IST',
    ],
    [
      'Research fee     ' + money(o.base),
      (live ? 'GST (' + o.gstPercent + '%)    ' : 'Illustrative GST (18%)    ') +
        money(tax(o.base, o.gstPercent)),
      (live ? 'Amount received    ' : 'Preview total    ') + money(o.amount),
      'Status    ' + o.status + (o.refund != null ? '    /    Refund ' + money(o.refund) : ''),
    ],
    [
      live
        ? 'Payment acknowledgement only. Contact the desk for the applicable tax invoice.'
        : 'Sandbox receipt. No funds collected. No tax credit or entitlement to live research.',
      disclaimer,
    ],
  ])
}
export function researchPDF(calls, plans) {
  return pdf('Research-' + calls[0].id, 'Research rationale   /   ' + calls.length + ' record(s)', [
    ...calls.map((c) => [
      c.id + '   /   ' + c.symbol + '   /   ' + c.side + '   /   ' + c.status,
      plans.find((p) => p.id === c.plan)?.name +
        '   |   ' +
        c.author +
        '   |   ' +
        date(c.at, true) +
        ' IST',
      c.contract || 'Cash or portfolio',
      'Entry ' +
        c.entry +
        ' - ' +
        c.high +
        '   /   Stop ' +
        c.stop +
        '   /   Targets ' +
        c.targets.join(', '),
      'Valid through ' + date(c.valid) + '   /   Revision ' + c.version,
      c.note,
      'Disclosure - ' + c.disclosure,
      'Record - ' + c.filing,
      ...c.history
        .filter((h) => !h.text.startsWith('{'))
        .map((h) => date(h.at, true) + '   ' + h.by + '   ' + h.text),
    ]),
    ['Risk notice', disclaimer],
  ])
}
