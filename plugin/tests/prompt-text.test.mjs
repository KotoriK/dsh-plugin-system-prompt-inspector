import test from 'node:test'
import assert from 'node:assert/strict'
import { project } from '../src/client/prompt-text.ts'

test('projects section boundaries and run positions without inserting source labels into the compared text', () => {
  const projected = project({
    sections: [
      { name: 'section-one', line: 1, runs: [
        { source: 'plugin-one', text: ' a\r\n\r\n' },
        { source: 'plugin-two', text: '\tb' },
      ] },
      { name: 'section-two', line: 5, runs: [{ source: null, text: '𝕏\n' }] },
      { name: 'section-three', line: 7, runs: [{ source: null, text: 'end' }] },
    ],
  })
  assert.equal(projected.text, ' a\r\n\r\n\tb\n\n𝕏\n\nend')
  assert.deepEqual(projected.runs.map(({ start, end }) => [start, end]), [[1,2],[3,3],[5,5],[7,7]])
})
