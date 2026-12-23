// npm run check:z [-- --init | --update] kiểm tra cả CSS nhúng trong JS và style của React.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const budgetFile = path.join(root, 'dev', 'z-index-budget.json')

export function countZIndex(source) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const declarations = /(?<![\w-])(?:z-index|zIndex)["']?\s*:\s*["']?\+?(\d+)\b/gi
  return [...clean.matchAll(declarations)].filter((match) => Number(match[1]) >= 100).length
}

export function measure() {
  const counts = {}
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(file)
      else if (/\.(css|[cm]?[jt]sx?)$/i.test(entry.name)) {
        const rel = path.relative(root, file).split(path.sep).join('/')
        if (rel === 'src/styles/tokens.css') continue
        const n = countZIndex(fs.readFileSync(file, 'utf8'))
        if (n) counts[rel] = n
      }
    }
  }
  walk(path.join(root, 'src'))
  return counts
}

export function compare(current, budget) {
  const errors = []
  for (const [file, count] of Object.entries(current)) {
    const limit = budget[file] ?? 0
    if (count > limit) errors.push(`${file}: ${count} z-index viết cứng ≥ 100, mốc ${limit}`)
  }
  const lowered = Object.keys(budget).filter((file) => (current[file] ?? 0) < budget[file])
  return { errors, lowered }
}

function main() {
  const mode = process.argv[2]
  const current = measure()
  const out = (line) => process.stdout.write(`${line}\n`)
  const fail = (message) => { process.exitCode = 1; out(message) }
  if (mode === '--init' && fs.existsSync(budgetFile)) return fail('Đã có z-index-budget.json. Dùng --update để hạ mốc.')
  const budget = mode === '--init' ? current : JSON.parse(fs.readFileSync(budgetFile, 'utf8'))
  const { errors, lowered } = compare(current, budget)
  if (errors.length) return fail([...errors, 'Hãy dùng biến --z-* trong tokens.css. Mốc chỉ được giảm.'].join('\n'))
  if (mode === '--update' || mode === '--init') {
    const sorted = Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b)))
    fs.writeFileSync(budgetFile, `${JSON.stringify(sorted, null, 2)}\n`, { flag: mode === '--init' ? 'wx' : 'w' })
  } else if (lowered.length) out(`${lowered.length} file đã giảm. Chạy npm run check:z -- --update để hạ mốc.`)
  const total = Object.values(current).reduce((sum, n) => sum + n, 0)
  out(`Đạt kiểm tra z-index. Còn ${total} khai báo viết cứng ≥ 100 trong ${Object.keys(current).length} file.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
