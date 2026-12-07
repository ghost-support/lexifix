import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildAbbreviationFindings } from './abbreviations'
import { buildBlocks } from './blocks'
import type { ParagraphContext } from '../types'

function analyze(paragraphs: string[], contexts?: ParagraphContext[]) {
  return buildAbbreviationFindings(buildBlocks(paragraphs, contexts))
}

function findingsFor(paragraphs: string[], abbreviation: string, contexts?: ParagraphContext[]) {
  return analyze(paragraphs, contexts).filter((finding) => finding.details.kind === 'abbreviation' && finding.details.abbreviation === abbreviation)
}

test('counts abbreviations and expansions once per definition and applies thresholds independently', () => {
  const findings = findingsFor(['Abstract', 'Magnetic resonance imaging (MRI) was used. MRI was useful.', 'Introduction', 'MRI was used.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].details.kind === 'abbreviation' && findings[0].details.mainTextCount, 1)
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging')
  assert.equal(findings[0].locations[0].blockId, 'p-3')
})

test('expands a single abstract occurrence without changing an eligible main-text definition', () => {
  const findings = findingsFor(['Abstract', 'MRI was used.', 'Introduction', 'Magnetic resonance imaging (MRI) was used. MRI improved MRI scans.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].locations[0].blockId, 'p-1')
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging')
})

test('first occurrence is defined even when definition appears later', () => {
  const findings = findingsFor(['Introduction', 'MRI was used.', 'Magnetic resonance imaging (MRI) helped.', 'MRI helped again.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging (MRI)')
  assert.equal(findings[0].locations[0].blockId, 'p-1')
})

test('defines a first expanded term without double-counting a later definition', () => {
  const findings = findingsFor(['Introduction', 'Magnetic resonance imaging helped.', 'Magnetic resonance imaging (MRI) helped. MRI was useful.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging (MRI)')
})

test('definition and abbreviation below threshold become full terms', () => {
  const findings = findingsFor(['Introduction', 'Magnetic resonance imaging (MRI) was used. MRI helped.'], 'MRI')
  assert.equal(findings.length, 2)
  assert.deepEqual(findings.map((finding) => finding.suggestion), ['Magnetic resonance imaging', 'Magnetic resonance imaging'])
})

test('uses table definitions as reference without editing or counting table content', () => {
  const contexts: ParagraphContext[] = [{ kind: 'heading' }, { kind: 'table' }, { kind: 'paragraph' }]
  const findings = findingsFor(['Introduction', 'Magnetic resonance imaging (MRI)', 'MRI helped. MRI helped. MRI helped.'], 'MRI', contexts)
  assert.equal(findings.length, 1)
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging (MRI)')
  assert.equal(findings[0].locations[0].blockId, 'p-2')
  assert.equal(findings[0].details.kind === 'abbreviation' && findings[0].details.mainTextCount, 3)
})

test('caption definitions do not trigger independent edits or count towards the main text', () => {
  const findings = findingsFor(['Introduction', 'Figure 1. Magnetic resonance imaging (MRI).', 'MRI helped.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].locations[0].blockId, 'p-2')
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging')
})

test('keeps a single expanded term unchanged', () => {
  assert.equal(findingsFor(['Abstract', 'Magnetic resonance imaging helped.', 'Introduction', 'Magnetic resonance imaging (MRI) helped. MRI was useful. MRI was repeated.'], 'MRI').length, 0)
})

test('reports unknown and conflicting expansions for manual review', () => {
  const unknown = findingsFor(['Abstract', 'MRI helped.'], 'MRI')
  assert.equal(unknown[0].status, 'manual_review')
  assert.equal(unknown[0].suggestion, null)
  const ambiguous = findingsFor(['Introduction', 'Magnetic resonance imaging (MRI) helped.', 'Molecular resonance imaging (MRI) helped.', 'MRI was useful.'], 'MRI')
  assert.equal(ambiguous[0].status, 'manual_review')
  assert.equal(ambiguous[0].details.kind === 'abbreviation' && ambiguous[0].details.issueType, 'ambiguous_definition')
})

test('ends the abstract at a standalone keywords heading', () => {
  const findings = findingsFor(['Abstract', 'Magnetic resonance imaging (MRI) helped. MRI helped.', 'Keywords', 'MRI', 'Introduction', 'MRI helped.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].locations[0].blockId, 'p-5')
  assert.equal(findings[0].details.kind === 'abbreviation' && findings[0].details.mainTextCount, 1)
})

test('supports inline abstracts and styled unnumbered main headings', () => {
  const contexts: ParagraphContext[] = [{ kind: 'heading', headingLevel: 1 }, { kind: 'paragraph' }, { kind: 'heading', headingLevel: 1 }, { kind: 'paragraph' }]
  const findings = findingsFor(['Abstract: MRI helped.', 'MRI improved scans.', 'Study design', 'Magnetic resonance imaging (MRI) helped.'], 'MRI', contexts)
  assert.equal(findings.length, 2)
  assert.equal(findings[0].suggestion, 'Magnetic resonance imaging (MRI)')
  assert.equal(findings[1].suggestion, 'Magnetic resonance imaging')
})

test('recognizes abbreviations with digits and hyphenated expansion words', () => {
  const findings = findingsFor(['Introduction', 'Type 2 diabetes (T2D) was studied. T2D improved.'], 'T2D')
  assert.equal(findings.length, 2)
  assert.equal(findings[0].suggestion, 'Type 2 diabetes')
  assert.equal(findings[1].suggestion, 'Type 2 diabetes')
  const hyphenated = findingsFor(['Introduction', 'Tumor-necrosis factor (TNF) increased.'], 'TNF')
  assert.equal(hyphenated[0].suggestion, 'Tumor-necrosis factor')
})

test('recognizes and corrects reversed definitions without double counting', () => {
  const findings = findingsFor(['Introduction', 'MRI (magnetic resonance imaging) helped. MRI helped. MRI helped.'], 'MRI')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].original, 'MRI (magnetic resonance imaging)')
  assert.equal(findings[0].suggestion, 'magnetic resonance imaging (MRI)')
  assert.equal(findings[0].details.kind === 'abbreviation' && findings[0].details.mainTextCount, 3)
  const below = findingsFor(['Introduction', 'MRI (magnetic resonance imaging) helped.'], 'MRI')
  assert.equal(below[0].suggestion, 'magnetic resonance imaging')
})

test('flags unknown alphanumeric abbreviations for manual review', () => {
  for (const abbreviation of ['IL-6', 'COVID-19', 'HbA1c', 'T2D']) {
    const findings = findingsFor(['Introduction', `${abbreviation} was measured.`], abbreviation)
    assert.equal(findings[0]?.status, 'manual_review', abbreviation)
    assert.equal(findings[0]?.suggestion, null)
  }
})

test('ignores bibliography entries and uses manuscript definitions before table references', () => {
  const contexts: ParagraphContext[] = [{ kind: 'heading' }, { kind: 'table' }, { kind: 'paragraph' }, { kind: 'heading' }, { kind: 'paragraph' }]
  const findings = findingsFor(['Introduction', 'Molecular resonance imaging (MRI)', 'Magnetic resonance imaging (MRI) helped. MRI improved.', 'References', 'MRI. MRI. MRI.'], 'MRI', contexts)
  assert.equal(findings.length, 2)
  assert.ok(findings.every((finding) => finding.details.kind === 'abbreviation' && finding.details.mainTextCount === 2))
  assert.ok(findings.every((finding) => finding.suggestion === 'Magnetic resonance imaging'))
  assert.ok(findings.every((finding) => finding.locations.every((location) => location.blockId === 'p-2')))
})

test('does not infer definitions from ordinary parenthetical words or quotes', () => {
  assert.equal(findingsFor(['Introduction', 'This is the answer (the). THE was repeated.'], 'the').length, 0)
  const quoted = findingsFor(['Introduction', '“Magnetic resonance imaging (MRI)” was quoted. MRI helped.'], 'MRI')
  assert.equal(quoted[0].status, 'manual_review')
})
