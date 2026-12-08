import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { istWordTimestamp } from './format'

test('Word revision timestamps preserve India Standard Time as a wall-clock value', () => {
  assert.equal(istWordTimestamp(new Date('2026-12-08T06:59:00.000Z')), '2026-12-08T12:29:00')
})
