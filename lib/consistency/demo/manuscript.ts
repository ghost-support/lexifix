import type { DemoBlock, SectionId } from '../types'

export const SECTION_TITLES: Record<SectionId, string> = {
  abstract: 'Abstract',
  introduction: '1. Introduction',
  method: '2. Method',
  findings: '3. Findings',
  conclusion: '4. Conclusion',
}

/**
 * Built-in sample manuscript. Demonstration findings are anchored to this text,
 * not to the user's uploaded file.
 */
export const DEMO_MANUSCRIPT: DemoBlock[] = [
  {
    id: 'title',
    kind: 'title',
    sectionId: 'abstract',
    text: 'Adopting Automated Review Tools in Regional Publishing Houses',
  },
  { id: 'abstract-heading', kind: 'heading', sectionId: 'abstract', text: 'Abstract' },
  {
    id: 'abstract-body',
    kind: 'paragraph',
    sectionId: 'abstract',
    text:
      'This study examines how Natural Language Processing (NLP) tools are adopted by editors at mid-sized publishing houses. Using semi-structured interviews, we found that editors recieve more consistent output when the Natural Language Processing pipelines are configured to match house style. Five teams were studied over 3 weeks.',
  },
  { id: 'intro-heading', kind: 'heading', sectionId: 'introduction', text: '1. Introduction' },
  {
    id: 'intro-body',
    kind: 'paragraph',
    sectionId: 'introduction',
    text:
      'Publishing teams have long relied on a house Style Guide to keep documents consistent. In practice, editors often disagree about the color of a heading, how to organize a list, and how to write a date. Automated review tools promise to accomodate these disagreements, and they often lean on a shared checklist. Oxford university press has described similar workflows in earlier guidance, but such tools are rarely evaluated in real editorial work. Many houses now test artificial intelligence tools, yet few report results. Our aim is to describe how editors at regional houses use these tools, and where they remain uncertain.',
  },
  { id: 'method-heading', kind: 'heading', sectionId: 'method', text: '2. Method' },
  {
    id: 'method-body',
    kind: 'paragraph',
    sectionId: 'method',
    text:
      'Participants were 12 editors and 4 proofreaders from five publishing houses. Each session lasted eight minutes of structured review. We reviewed manuscripts, style guides and proofing logs from each house. Each editor also analyzed a sample chapter, and the Meridian Press Guild supplied the rubric. Coding was performed in two rounds, and disagreements were resolved by discussion. Researchers kept the process untill all codes were agreed.',
  },
  { id: 'method-subheading', kind: 'heading', sectionId: 'method', text: '2.1 Artificial Intelligence Tools' },
  {
    id: 'method-tools',
    kind: 'paragraph',
    sectionId: 'method',
    text:
      'Scanned proofs were processed with Optical Character Recognition (OCR), and the OCR text was compared with the typeset copy. Each automated review tool was configured with the house style guide before testing, and a neccessary step was to record its settings.',
  },
  { id: 'findings-heading', kind: 'heading', sectionId: 'findings', text: '3. Findings' },
  {
    id: 'findings-body-1',
    kind: 'paragraph',
    sectionId: 'findings',
    text:
      'Editors reported that the tools made less errors in headings than in body text. Most editors used a large language model (LLM) for summaries, and the LLM output was then checked against the style sheet. Reviewers logged corrections in the tracker ( see Table 1 ) and recorded each change.Next, the proofs were compared. The first round -- which lasted three weeks -- showed that tracked changes, comments and revisions were easy to lose.',
  },
  {
    id: 'findings-body-2',
    kind: 'paragraph',
    sectionId: 'findings',
    text:
      'The tool had a positive affect on consistency. Reviewers said the colour and behavior of a document mattered most, and that proof reading was faster with the tool. Some errors still occured, and a few were missed entirely. grammarly was also tested in two houses and produced similar results. Every automated review run was logged.',
  },
  {
    id: 'findings-body-3',
    kind: 'paragraph',
    sectionId: 'findings',
    text:
      'The survey closed on 5th March at 9am. Several proofreaders also commented on the definately useful output of the tool, and proofreading was described as a shared task. Decision making remained with the  managing editor, and co-authors reviewed drafts by email. Decision-making was shared across the team, and the coauthors approved each revision.',
  },
  {
    id: 'findings-body-4',
    kind: 'paragraph',
    sectionId: 'findings',
    text:
      'The contract includes a non-disclosure clause, and the nondisclosure terms apply to all reviewers. Reviewers also sent e-mail summaries of each session to the research team.',
  },
  { id: 'conclusion-heading', kind: 'heading', sectionId: 'conclusion', text: '4. Conclusion' },
  {
    id: 'conclusion-body-1',
    kind: 'paragraph',
    sectionId: 'conclusion',
    text:
      ' Thisis the first step toward a shared evaluation method. The approach relies on an AR tool and a clear style sheet. Artificial Intelligence helped editors notice variance, but Artificial Intelligence did not replace judgment. Editors must seperate drafts before review.',
  },
  {
    id: 'conclusion-body-2',
    kind: 'paragraph',
    sectionId: 'conclusion',
    text:
      'Future work should test the same workflow in larger teams. One proofreader wrote, "the colour of the proof is what counts," and the team agreed to preserve that quotation exactly as written. Standards such as the Chicago Manual of Style may also guide future rules.',
  },
]

export const BLOCK_BY_ID = Object.fromEntries(DEMO_MANUSCRIPT.map((b) => [b.id, b])) as Record<string, DemoBlock>

export function getParagraphNumber(blockId: string): number {
  const paragraphs = DEMO_MANUSCRIPT.filter((b) => b.kind === 'paragraph')
  return paragraphs.findIndex((b) => b.id === blockId) + 1
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

export const DEMO_MANUSCRIPT_WORD_COUNT = DEMO_MANUSCRIPT.reduce((sum, b) => sum + countWords(b.text), 0)
