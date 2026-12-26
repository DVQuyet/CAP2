// Danh sách biểu tượng Material Symbols cần tải: quét mã trong src, ghi vào &icon_names= của Frontend/index.html.
//   node dev/icon-font.mjs            so với index.html, thoát 1 nếu lệch
//   node dev/icon-font.mjs --update   ghi lại danh sách vào index.html
// Quét rộng có chủ ý: mọi chuỗi trong nháy hoặc chữ trong thẻ JSX trùng một tên biểu tượng có thật đều được giữ
// (thừa vài tên chỉ tốn vài KB, thiếu một tên là giao diện hiện chữ thô).
// Biểu tượng admin tự gõ ở trang giới thiệu không nằm trong mã: src/app/LandingIconFont.jsx tải font đầy đủ khi cần.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const indexFile = path.join(root, 'index.html')
const namesFile = path.join(root, 'dev', 'material-symbols-names.txt')
const QUOTED = /(["'`])([a-z0-9_]+)\1/g
const JSX_TEXT = />\s*([a-z0-9_]+)\s*</g
const SYMBOL_TEXT = /material-symbols-outlined[^>]*>\s*([a-z0-9_]+)\s*</g
const LINK_NAMES = /(family=Material\+Symbols\+Outlined[^"]*?&icon_names=)([a-z0-9_,]*)/

export const knownIcons = () => new Set(
  fs.readFileSync(namesFile, 'utf8').split('\n').filter((line) => !line.startsWith('#')).join(' ').split(/\s+/).filter(Boolean),
)

export function iconsInText(text, known) {
  const found = new Set()
  for (const match of text.matchAll(QUOTED)) if (known.has(match[2])) found.add(match[2])
  for (const match of text.matchAll(JSX_TEXT)) if (known.has(match[1])) found.add(match[1])
  return found
}

// Tên viết thẳng trong thẻ biểu tượng nhưng không có trong font (gõ sai): sẽ hiện chữ thô.
export const unknownSymbols = (text, known) => [...text.matchAll(SYMBOL_TEXT)].map((match) => match[1]).filter((name) => !known.has(name))

export function sourceFiles(dir = path.join(root, 'src'), out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(full, out)
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

export function scanIcons() {
  const known = knownIcons()
  const icons = new Set()
  const unknown = []
  for (const file of sourceFiles()) {
    const text = fs.readFileSync(file, 'utf8')
    for (const name of iconsInText(text, known)) icons.add(name)
    for (const name of unknownSymbols(text, known)) unknown.push(`${path.relative(root, file)}: ${name}`)
  }
  return { icons: [...icons].sort(), unknown }
}

export const linkedIcons = (html = fs.readFileSync(indexFile, 'utf8')) => (html.match(LINK_NAMES)?.[2] || '').split(',').filter(Boolean)

function main() {
  const { icons, unknown } = scanIcons()
  if (process.argv.includes('--update')) {
    const html = fs.readFileSync(indexFile, 'utf8')
    if (!LINK_NAMES.test(html)) throw new Error('index.html thiếu &icon_names= ở thẻ link Material Symbols')
    fs.writeFileSync(indexFile, html.replace(LINK_NAMES, `$1${icons.join(',')}`))
  }
  const linked = new Set(linkedIcons())
  const missing = icons.filter((name) => !linked.has(name))
  const extra = [...linked].filter((name) => !icons.includes(name))
  process.stdout.write(`${icons.length} biểu tượng trong mã, ${linked.size} trong index.html\n`)
  if (unknown.length) process.stdout.write(`Không có trong font: ${unknown.join('; ')}\n`)
  if (missing.length) process.stdout.write(`Thiếu: ${missing.join(', ')}\n`)
  if (extra.length) process.stdout.write(`Thừa: ${extra.join(', ')}\n`)
  if (missing.length || extra.length || unknown.length) process.exitCode = 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
