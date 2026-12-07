import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildBlocks } from './blocks'
import { buildSpacingFindings } from './style'

test('extra spaces retain their exact range and replacement', () => {
  const finding = buildSpacingFindings(buildBlocks(['The  colour']))[0]
  assert.equal(finding.subcategory, 'Extra spaces')
  assert.deepEqual(finding.locations[0], { blockId: 'p-0', start: 3, end: 5, replacement: ' ' })
})
