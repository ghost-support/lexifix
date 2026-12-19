import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { categoryDecision, decide, undoAcceptance } from './decisions'
import { categoryStats } from './metrics'
import type { Finding } from './types'

const typo: Finding = {
  id: 'typo', category: 'spelling', subcategory: 'General spelling', original: 'teh',
  suggestion: 'the', explanation: '', severity: 'high', confidence: 0.98, status: 'pending',
  locations: [], details: { kind: 'spelling', variety: 'general', issueType: 'misspelling' },
}
const uncertain: Finding = {
  ...typo, id: 'possible', details: { kind: 'spelling', variety: 'general', issueType: 'possible typo' },
}
const stats = (items: Finding[]) => categoryStats(items).find((row) => row.id === 'spelling')!

test('category action counts only eligible findings and undo preserves other decisions', () => {
  const items = [
    typo, uncertain, decide({ ...typo, id: 'manual' }, 'accepted'),
    { ...typo, id: 'second' }, { ...typo, id: 'other', category: 'spacing' as const },
  ]
  assert.equal(stats(items).eligible, 2)
  const accepted = categoryDecision(items, 'spelling', false)
  assert.equal(stats(accepted).eligible, 0)
  assert.equal(stats(accepted).bulkAccepted, 2)
  assert.equal(accepted[1], uncertain)
  assert.equal(accepted[4], items[4])
  accepted[3] = decide(accepted[3], 'rejected')
  const undone = categoryDecision(accepted, 'spelling', true)
  assert.deepEqual(undone.map((f) => f.status), ['pending', 'pending', 'accepted', 'rejected', 'pending'])
  assert.equal(stats(undone).bulkAccepted, 0)
  assert.equal(stats(undone).eligible, 1)
})

test('no action for pending manual-only findings or missing replacements', () => {
  const missing = { ...typo, suggestion: null }
  const items: Finding[] = [uncertain, missing, { ...typo, details: { kind: 'ai', manualReviewRecommended: true } }]
  assert.equal(stats(items).eligible, 0)
  assert.deepEqual(categoryDecision(items, 'spelling', false), items)
  assert.equal(decide(missing, 'accepted'), missing)
})

test('individual undo restores prior status, even after repeated Enter', () => {
  const accepted = decide(decide(typo, 'ignored'), 'accepted')
  assert.equal(undoAcceptance(decide(accepted, 'accepted')).status, 'ignored')
  assert.equal(undoAcceptance(decide(accepted, 'rejected')).status, 'rejected')
})
