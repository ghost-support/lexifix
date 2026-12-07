import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildBlocks } from './blocks'
import { buildNumberFindings } from './numbers'
import type { EditorialPreferences } from '../types'

const preferences: EditorialPreferences = {
  spelling: 'american', serialComma: 'use', dateFormat: 'us',
  numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: true },
}

function mixed(text: string) {
  return buildNumberFindings(buildBlocks([text]), preferences).filter((finding) =>
    finding.details.kind === 'number_format' && finding.details.ruleType === 'chicago_mixed')
}

test('flags spelled-out numbers mixed with numerals for manual review', () => {
  assert.equal(mixed('The sample included three women and 12 men.')[0]?.status, 'manual_review')
  assert.equal(mixed('The sample included three women and 5 men.')[0]?.status, 'manual_review')
  assert.equal(mixed('The sample included 3 women and 12 men.')[0]?.status, 'manual_review')
  assert.equal(mixed('The sample included three women and 100 men.')[0]?.status, 'manual_review')
  assert.equal(mixed('The sample included three women and twelve men.').length, 0)
})

test('preserves numerals in classifications such as type 2 diabetes', () => {
  const findings = buildNumberFindings(buildBlocks(['Type 2 diabetes was studied.']), preferences)
  assert.equal(findings.filter((finding) => finding.details.kind === 'number_format' && finding.details.ruleType === 'spell_out').length, 0)
})
