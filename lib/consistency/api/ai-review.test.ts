import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { locateFindings, makeChunks, segmentBlocks } from './ai-review'
import type { AiFinding } from '../ai-schema'
import type { DocumentBlock } from '../types'

const proposal: AiFinding = { blockId: 'p-0', original: 'teh', suggestion: 'the', category: 'spelling', subcategory: 'Typo', explanation: 'Misspelling.', confidence: 0.9, manualReview: false }

test('review preserves offsets for long paragraphs and chunks', () => {
  const blocks: DocumentBlock[] = [{ id: 'p-0', index: 0, text: 'a'.repeat(10000) + 'teh end' }]
  const segments = segmentBlocks(blocks)
  assert.equal(makeChunks(segments).length, 2)
  assert.deepEqual(locateFindings([proposal], segments, [])[0].locations[0], { blockId: 'p-0', start: 10000, end: 10003, replacement: 'the' })
})

test('ambiguous, invented and duplicate matches are discarded', () => {
  const repeated: DocumentBlock[] = [{ id: 'p-0', index: 0, text: 'teh and teh' }]
  assert.equal(locateFindings([proposal], segmentBlocks(repeated), []).length, 0)
  assert.equal(locateFindings([{ ...proposal, original: 'invented' }], segmentBlocks(repeated), []).length, 0)
  const single = segmentBlocks([{ id: 'p-0', index: 0, text: 'teh' }])
  const existing = locateFindings([proposal], single, [])
  assert.equal(locateFindings([proposal], single, existing).length, 0)
})

test('uncertain suggestions need manual review', () => {
  const segments = segmentBlocks([{ id: 'p-0', index: 0, text: 'teh' }])
  assert.equal(locateFindings([{ ...proposal, confidence: 0.5 }], segments, [])[0].status, 'manual_review')
  assert.equal(locateFindings([{ ...proposal, suggestion: null }], segments, [])[0].status, 'manual_review')
})
