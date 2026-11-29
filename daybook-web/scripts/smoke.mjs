/**
 * Mobile-viewport smoke test of the Daybook golden path (PRD flow A/B/D).
 * Drives system Chrome via playwright-core: node scripts/smoke.mjs [url]
 */
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:5173'
const results = []
function ok(name) {
  results.push({ name, pass: true })
  console.log(`  ✓ ${name}`)
}
function fail(name, detail) {
  results.push({ name, pass: false })
  console.error(`  ✗ ${name} — ${detail}`)
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
})
const page = await ctx.newPage()
page.setDefaultTimeout(8000)

async function step(name, fn) {
  try {
    await fn()
    ok(name)
  } catch (e) {
    fail(name, e.message?.split('\n')[0])
  }
}

console.log(`Daybook smoke test → ${url}`)

await step('page loads', () => page.goto(url))

/* ---- flow B: onboarding ---- */
await step('onboarding: language zh', () => page.getByText('简体中文', { exact: false }).first().click())
await step('onboarding: currency CNY', () => page.getByText('人民币').first().click())
await step('onboarding: budget 5000', async () => {
  await page.locator('input[type="number"]').fill('5000')
  await page.getByRole('button', { name: '下一步' }).click()
})
await step('onboarding: reminder later', () => page.getByRole('button', { name: '以后再说' }).click())
await step('onboarding: record first entry CTA opens sheet', () =>
  page.getByRole('button', { name: '记第一笔' }).click().then(() => page.locator('.entry-sheet').waitFor()))

/* ---- flow A: keypad-first entry ---- */
await step('entry: keypad 3,2', async () => {
  await page.locator('.keypad button[aria-label="3"]').click()
  await page.locator('.keypad button[aria-label="2"]').click()
})
await step('entry: tap suggested category saves', async () => {
  await page.locator('.cat-chip').first().click()
  await page.locator('.entry-sheet').waitFor({ state: 'detached' })
})
await step('entry: undo toast appears', async () => {
  await page.locator('.toast').waitFor()
  await page.getByRole('button', { name: '撤销' }).click()
})
await step('entry: undo removed the entry (today total back to 0)', async () => {
  await page.waitForTimeout(600)
  const amt = await page.locator('.today-total .amount').innerText()
  if (amt.replace(/[^\d]/g, '') !== '0') throw new Error(`today total = ${amt}`)
})

/* ---- flow A + FR-1.7: NL quick entry ---- */
await step('entry: open via + FAB', async () => {
  await page.locator('.fab, .nav-add, [class*="add"]').first().click().catch(async () => {
    await page.getByRole('button', { name: '+' }).click()
  })
  await page.locator('.entry-sheet').waitFor()
})
await step('entry: NL "咖啡 32" parses to note + amount', async () => {
  await page.locator('.amount-box input').fill('咖啡 32')
  const hint = await page.locator('.nl-parsed').innerText()
  if (!hint.includes('咖啡') || !hint.includes('32')) throw new Error(`hint = ${hint}`)
})
await step('entry: NL save via category chip', async () => {
  await page.locator('.cat-chip').first().click()
  await page.locator('.entry-sheet').waitFor({ state: 'detached' })
})
await step('home: today total ¥32 with animated number', async () => {
  await page.waitForTimeout(700)
  const amt = await page.locator('.today-total .amount').innerText()
  if (!amt.includes('32')) throw new Error(`today total = ${amt}`)
})
await step('home: streak pill shows 🔥 1', async () => {
  const pill = await page.locator('.streak-pill').innerText()
  if (!pill.includes('1')) throw new Error(`streak = ${pill}`)
})

/* ---- recurring (FR-5) ---- */
await step('entry: monthly repeat creates subscription', async () => {
  await page.locator('.fab').click()
  await page.locator('.amount-box input').fill('15')
  await page.locator('.chip', { hasText: '每月' }).first().click()
  await page.locator('.cat-chip').first().click()
  await page.locator('.entry-sheet').waitFor({ state: 'detached' })
})

/* ---- month view (FR-6) ---- */
await step('nav: month view renders total + heatmap', async () => {
  await page.locator('[class*="nav"] button', { hasText: '月度' }).first().click()
  await page.locator('.heatmap').waitFor()
  const hero = await page.locator('.month-hero .amount').innerText()
  if (!hero.includes('47')) throw new Error(`month total = ${hero}`)
})
await step('month: heatmap has filled day cells', async () => {
  const cells = await page.locator('.hm-cell.has').count()
  if (cells < 1) throw new Error('no filled cells')
})
await step('month: category drilldown opens with trend', async () => {
  await page.locator('.legend .li').first().click()
  await page.locator('.drill-trend').waitFor()
  await page.locator('.sheet .head .x').click()
})

/* ---- search (FR-8) ---- */
await step('search: finds 咖啡 entry', async () => {
  await page.locator('[class*="nav"] button', { hasText: '搜索' }).first().click()
  await page.locator('.search-input input').fill('咖啡')
  const meta = await page.locator('.result-meta').innerText()
  if (!meta.includes('1')) throw new Error(`results = ${meta}`)
})

/* ---- settings (FR-10) ---- */
await step('settings: subscriptions screen lists 1 item', async () => {
  await page.locator('[class*="nav"] button', { hasText: '设置' }).first().click()
  await page.locator('.setting-row', { hasText: '订阅与周期' }).click()
  await page.locator('.cat-manage-row').first().waitFor()
  const count = await page.locator('.cat-manage-row').count()
  if (count !== 1) throw new Error(`subs count = ${count}`)
})

/* ---- storage banner guard (PRD §9) ---- */
await step('persistence: reload keeps entries', async () => {
  await page.reload()
  await page.waitForTimeout(500)
  await page.locator('[class*="nav"] button', { hasText: '今日' }).first().click()
  const amt = await page.locator('.today-total .amount').innerText()
  if (!amt.includes('47')) throw new Error(`today total after reload = ${amt}`)
})

/* ---- transfer (FR-3.3) ---- */
await step('transfer: sheet switches to transfer mode', async () => {
  await page.locator('.fab').click()
  await page.locator('.entry-sheet').waitFor()
  await page.locator('.chip', { hasText: '转账' }).first().click()
  await page.locator('.chip-static', { hasText: '转入' }).waitFor()
})
await step('transfer: from wechat to bank saves', async () => {
  await page.locator('.amount-box input').fill('100')
  await page.locator('.chip', { hasText: '微信支付' }).first().click()
  await page.locator('.chip', { hasText: '银行卡' }).nth(1).click()
  await page.locator('.entry-sheet .btn-primary').click()
  await page.locator('.entry-sheet').waitFor({ state: 'detached' })
})
await step('transfer: excluded from today total, shown in day list', async () => {
  await page.waitForTimeout(600)
  const amt = await page.locator('.today-total .amount').innerText()
  if (!amt.includes('47')) throw new Error(`today total = ${amt}`)
  const row = await page.locator('.row-entry', { hasText: '微信支付 → 银行卡' }).first().innerText()
  if (!row.includes('100')) throw new Error(`row = ${row}`)
})

/* ---- search filters (FR-8.2) ---- */
await step('search: amount max filter keeps ¥32 entry', async () => {
  await page.locator('[class*="nav"] button', { hasText: '搜索' }).first().click()
  await page.locator('.search-input input').fill('咖啡')
  await page.locator('.search-input .flt').click()
  await page.locator('.filter-grid input').nth(3).fill('50')
  await page.waitForTimeout(300)
  const meta = await page.locator('.result-meta').innerText()
  if (!meta.includes('1')) throw new Error(`results = ${meta}`)
})
await step('search: amount min filter excludes it', async () => {
  await page.locator('.filter-grid input').nth(2).fill('50')
  await page.waitForTimeout(300)
  const meta = await page.locator('.result-meta').innerText()
  if (meta.includes('1 ')) throw new Error(`results = ${meta}`)
})

/* ---- report card (FR-6.5) ---- */
await step('month: report card generates a PNG', async () => {
  await page.locator('[class*="nav"] button', { hasText: '月度' }).first().click()
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.locator('.report-card-btn').click(),
  ])
  const name = dl.suggestedFilename()
  if (!name.startsWith('daybook-report-') || !name.endsWith('.png')) throw new Error(`file = ${name}`)
})

/* ---- bill CSV import (FR-9.5) ---- */
await step('import: alipay CSV detected, 3 rows (income+refund skipped)', async () => {
  await page.locator('[class*="nav"] button', { hasText: '设置' }).first().click()
  await page.locator('.setting-row', { hasText: '导入账单 CSV' }).click()
  await page.locator('.sheet').waitFor()
  await page.setInputFiles('.sheet input[type="file"]', 'scripts/fixtures/alipay.csv')
  await page.locator('.import-summary').waitFor()
  const rows = await page.locator('.import-summary .row').nth(1).innerText()
  if (!rows.includes('3')) throw new Error(`rows = ${rows}`)
})
await step('import: confirm adds 3 entries', async () => {
  await page.getByRole('button', { name: '导入 3 条' }).click()
  await page.locator('.toast').waitFor()
})
await step('import: month total includes imported spending (¥217.8)', async () => {
  await page.locator('[class*="nav"] button', { hasText: '月度' }).first().click()
  await page.waitForTimeout(400)
  const hero = await page.locator('.month-hero .amount').innerText()
  if (!hero.includes('217')) throw new Error(`month total = ${hero}`)
})
await step('import: re-import same file is fully deduped', async () => {
  await page.locator('[class*="nav"] button', { hasText: '设置' }).first().click()
  await page.locator('.setting-row', { hasText: '导入账单 CSV' }).click()
  await page.locator('.sheet').waitFor()
  await page.setInputFiles('.sheet input[type="file"]', 'scripts/fixtures/alipay.csv')
  await page.getByRole('button', { name: '导入 3 条' }).click()
  const toast = await page.locator('.toast').innerText()
  if (!toast.includes('0') || !toast.includes('3')) throw new Error(`toast = ${toast}`)
})

/* ---- wechat bill import (FR-9.5) ---- */
await step('import: wechat CSV parses 4 expense rows (refund+income skipped)', async () => {
  await page.locator('.setting-row', { hasText: '导入账单 CSV' }).click()
  await page.locator('.sheet').waitFor()
  await page.setInputFiles('.sheet input[type="file"]', 'scripts/fixtures/wechat.csv')
  await page.locator('.import-summary').waitFor()
  const rows = await page.locator('.import-summary .row').nth(1).innerText()
  if (!rows.includes('4')) throw new Error(`rows = ${rows}`)
})
await step('import: wechat rows land in entries', async () => {
  await page.getByRole('button', { name: '导入 4 条' }).click()
  await page.locator('.toast').waitFor()
})

/* ---- generic CSV import with column mapping (FR-9.4) ---- */
await step('import: generic CSV auto-maps columns, 2 rows', async () => {
  await page.locator('.setting-row', { hasText: '导入账单 CSV' }).click()
  await page.locator('.sheet').waitFor()
  await page.setInputFiles('.sheet input[type="file"]', 'scripts/fixtures/generic.csv')
  await page.locator('.import-summary').waitFor()
  const rows = await page.locator('.import-summary .row').nth(1).innerText()
  if (!rows.includes('2')) throw new Error(`rows = ${rows}`)
  await page.locator('.map-block').waitFor()
})
await step('import: generic rows land in entries', async () => {
  await page.getByRole('button', { name: '导入 2 条' }).click()
  await page.locator('.toast').waitFor()
})

/* ---- weekly summary settings (FR-7.4) ---- */
await step('settings: weekly summary toggle reveals day+time', async () => {
  const row = page.locator('.setting-row', { hasText: '每周摘要' })
  await row.locator('.switch').click()
  await page.locator('.setting-row', { hasText: '摘要日' }).waitFor()
  await page.locator('.setting-row', { hasText: '摘要时间' }).waitFor()
})

/* ---- app lock (FR-10 PIN) ---- */
await step('settings: set PIN 1234 engages the lock', async () => {
  await page.locator('.setting-row', { hasText: '应用锁' }).first().click()
  await page.locator('.lock').waitFor()
  for (const k of ['1', '2', '3', '4']) await page.locator(`.lock .keypad button[aria-label="${k}"]`).click()
  await page.waitForTimeout(300)
  for (const k of ['1', '2', '3', '4']) await page.locator(`.lock .keypad button[aria-label="${k}"]`).click()
  // the set-mode sheet swaps to the app-level unlock lock — unlock with the same PIN
  await page.waitForTimeout(500)
  for (const k of ['1', '2', '3', '4']) await page.locator(`.lock .keypad button[aria-label="${k}"]`).click()
  await page.locator('.lock').waitFor({ state: 'detached' })
})
await step('lock: reload requires PIN; wrong PIN errors, right one unlocks', async () => {
  await page.reload()
  await page.locator('.lock').waitFor()
  for (const k of ['9', '9', '9', '9']) await page.locator(`.lock .keypad button[aria-label="${k}"]`).click()
  await page.waitForTimeout(400)
  const hint = await page.locator('.lock .hint').innerText()
  if (!hint.includes('PIN 不正确')) throw new Error(`hint = ${hint}`)
  for (const k of ['1', '2', '3', '4']) await page.locator(`.lock .keypad button[aria-label="${k}"]`).click()
  await page.locator('.lock').waitFor({ state: 'detached' })
})

await browser.close()

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
