import assert from 'node:assert/strict'
import { test } from 'node:test'
import { remember } from '../src/versions.ts'

function report(sequence, text, owner = 'fixture') {
  const section = { name: 'fixture', order: 1, text }
  return { sequence, complete: false, truncated: false,
    registered: [{ section, owner: { plugin: owner, fiber: 1 } }],
    steps: [], variables: [], final: [{ section, rendered: text }] }
}

test('identical assembly keeps its id, but a source-only change is a distinct version', () => {
  const first = remember([], report(1, 'alpha'))
  assert.equal(remember(first, report(2, 'alpha')), first)
  const second = remember(first, report(3, 'alpha', 'reviewer'))
  assert.equal(second.length, 2)
  assert.equal(second[1].id, first[0].id)
  assert.notEqual(second[0].id, first[0].id)
})

test('retains at most six distinct observations, without retaining oversized history', () => {
  let history = []
  for (let sequence = 1; sequence <= 10; sequence++) history = remember(history, report(sequence, 'version ' + sequence))
  assert.deepEqual(history.map(item => item.report.sequence), [10, 9, 8, 7, 6, 5])
  const large = remember(history, report(11, 'x'.repeat(4_100_000)))
  assert.deepEqual(large.map(item => item.report.sequence), [11])
})
