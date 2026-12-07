import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildBlocks } from './blocks'
import { buildDateFindings } from './dates'
import type { EditorialPreferences } from '../types'

const preferences: EditorialPreferences = {
  spelling: 'american', serialComma: 'use', dateFormat: 'us',
  numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: false },
}

function analyze(text: string) {
  return buildDateFindings(buildBlocks([text]), preferences)
}

test('invalid written dates require manual review, including non-leap years', () => {
  for (const text of ['31 February 2026', '29 February 2025', 'April 31, 2026']) {
    const finding = analyze(text)[0]
    assert.equal(finding?.status, 'manual_review', text)
    assert.equal(finding?.suggestion, null, text)
  }
})

test('numeric dates are converted only when unambiguous and calendar-valid', () => {
  for (const text of ['31/02/2026', '00/13/2026', '13/00/2026', '01/02/2026']) {
    const finding = analyze(text)[0]
    assert.equal(finding?.status, 'manual_review', text)
    assert.equal(finding?.suggestion, null, text)
  }
  assert.equal(analyze('29/02/2024')[0].suggestion, 'February 29, 2024')
  assert.equal(analyze('29/02/2025')[0].status, 'manual_review')
})
