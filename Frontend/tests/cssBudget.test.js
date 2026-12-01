import test from 'node:test'
import assert from 'node:assert/strict'
import { countHex, countBtnModalClasses, compare } from '../dev/check-css-budget.mjs'

test('countHex đếm hex 3/4/6/8 chữ số, bỏ qua thực thể HTML và id dài', () => {
  assert.equal(countHex('a{color:#fff;background:#1A2B3C;border:1px solid #12345678}'), 3)
  assert.equal(countHex('&#123; #abcde #root'), 0)
})

test('countBtnModalClasses đếm class duy nhất, bỏ tiền tố ui-', () => {
  const css = '.btn{} .btn:hover{} .my-modal .x{} .ui-btn{} .ui-modal-head{} .other{}'
  assert.equal(countBtnModalClasses(css), 2)
})

test('compare: vượt mốc và file mới là lỗi, giảm thì ghi nhận', () => {
  const budget = { hex: { a: 2, b: 3 }, classes: {} }
  const { errors, lowered } = compare({ hex: { a: 3, b: 1, c: 1 }, classes: {} }, budget)
  assert.equal(errors.length, 2)
  assert.deepEqual(lowered.hex, { b: 1 })
})
