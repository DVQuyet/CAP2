// K9: khóa số mã hex màu và số class *btn*/*modal* theo file. Số chỉ được giảm.
//   node dev/check-css-budget.mjs            so với dev/css-budget.json, thoát 1 nếu có file vượt mốc hoặc file mới vi phạm
//   node dev/check-css-budget.mjs --update   hạ mốc những file đã giảm (không bao giờ nâng mốc)
//   node dev/check-css-budget.mjs --init     ghi mốc lần đầu từ số hiện tại (từ chối nếu đã có file mốc)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'src')
const budgetFile = path.join(root, 'dev', 'css-budget.json')
const TOKENS = 'src/styles/tokens.css'

export function countHex(text) {
  // 3, 4, 6, 8 chữ số hex; bỏ qua #id dài khác và mã trong thực thể HTML (&#123;)
  return (text.match(/(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g) || []).length
}

export function countBtnModalClasses(css) {
  const names = new Set()
  for (const match of css.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) {
    const name = match[1]
    if (/btn|modal/i.test(name) && !name.startsWith('ui-')) names.add(name)
  }
  return names.size
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(css|jsx)$|Styles\.js$/.test(entry.name)) out.push(full)
  }
  return out
}

export function measure() {
  const hex = {}
  const classes = {}
  for (const file of walk(srcDir)) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (rel === TOKENS) continue
    const text = fs.readFileSync(file, 'utf8')
    const h = countHex(text)
    if (h) hex[rel] = h
    if (rel.endsWith('.css')) {
      const c = countBtnModalClasses(text)
      if (c) classes[rel] = c
    }
  }
  return { hex, classes }
}

const sorted = (obj) => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)))
const total = (obj) => Object.values(obj).reduce((a, b) => a + b, 0)

// Trả { errors, lowered } so số đo với mốc.
export function compare(current, budget) {
  const errors = []
  const lowered = { hex: {}, classes: {} }
  for (const kind of ['hex', 'classes']) {
    const label = kind === 'hex' ? 'mã hex màu' : 'class *btn*/*modal*'
    for (const [file, n] of Object.entries(current[kind])) {
      const limit = budget[kind][file]
      if (limit === undefined) errors.push(`${file}: file mới/chưa có mốc nhưng có ${n} ${label}`)
      else if (n > limit) errors.push(`${file}: ${n} ${label}, mốc ${limit}`)
      else if (n < limit) lowered[kind][file] = n
    }
    for (const file of Object.keys(budget[kind])) if (!(file in current[kind])) lowered[kind][file] = 0
  }
  return { errors, lowered }
}

function write(budget) {
  fs.writeFileSync(budgetFile, `${JSON.stringify({ hex: sorted(budget.hex), classes: sorted(budget.classes) }, null, 2)}\n`)
}

function main() {
  const out = (s) => process.stdout.write(`${s}\n`)
  const mode = process.argv[2]
  const current = measure()
  if (mode === '--init') {
    if (fs.existsSync(budgetFile)) { out('css-budget.json đã có; dùng --update để hạ mốc.'); process.exit(1) }
    write(current)
    out(`Đã ghi mốc: ${total(current.hex)} hex / ${Object.keys(current.hex).length} file, ${total(current.classes)} class btn/modal / ${Object.keys(current.classes).length} file.`)
    return
  }
  const budget = JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
  const { errors, lowered } = compare(current, budget)
  if (mode === '--update') {
    if (errors.length) { out(errors.join('\n')); out('Có file vượt mốc: sửa trước, --update không nâng mốc.'); process.exit(1) }
    const next = { hex: { ...budget.hex }, classes: { ...budget.classes } }
    for (const kind of ['hex', 'classes']) {
      for (const [file, n] of Object.entries(lowered[kind])) { if (n === 0) delete next[kind][file]; else next[kind][file] = n }
    }
    write(next)
    out(`Đã hạ mốc: ${total(next.hex)} hex, ${total(next.classes)} class btn/modal.`)
    return
  }
  if (errors.length) { out(errors.join('\n')); out('CSS budget ĐỎ: không thêm hex ngoài tokens.css, không thêm class nút/modal mới (dùng ui-*).'); process.exit(1) }
  const slack = Object.keys(lowered.hex).length + Object.keys(lowered.classes).length
  out(`CSS budget xanh: ${total(current.hex)} hex, ${total(current.classes)} class btn/modal.${slack ? ` ${slack} file đã giảm dưới mốc: chạy npm run check:css -- --update.` : ''}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
