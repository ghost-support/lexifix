import { z } from 'zod'

export const aiCategorySchema = z.enum([
  'spelling', 'serial_comma', 'hyphenation', 'abbreviation', 'number_format',
  'capitalization', 'spacing', 'date_format', 'data_usage', 'first_person', 'ai_issues',
])

export const aiFindingSchema = z.object({
  blockId: z.string().regex(/^p-\d+$/),
  original: z.string().min(1).max(1000),
  suggestion: z.string().max(1000).nullable(),
  category: aiCategorySchema,
  subcategory: z.string().min(1).max(120),
  explanation: z.string().min(1).max(1000),
  confidence: z.number().min(0).max(1),
  manualReview: z.boolean(),
})

export const aiFindingsSchema = z.object({ findings: z.array(aiFindingSchema).max(100) })
export type AiFinding = z.infer<typeof aiFindingSchema>

const preferencesSchema = z.object({
  spelling: z.enum(['british', 'american', 'hybrid_ize']),
  serialComma: z.enum(['use', 'omit']),
  dateFormat: z.enum(['uk', 'us']),
  numberRules: z.object({ unitsAsNumerals: z.boolean(), spellOutSentenceStart: z.boolean(), flagMixedSentences: z.boolean() }),
})

const blockSchema = z.object({ id: z.string().regex(/^p-\d+$/), text: z.string().max(12000), kind: z.string().max(30) })
export const aiRequestSchema = z.object({
  mode: z.enum(['context', 'chunk', 'final']),
  preferences: preferencesSchema,
  blocks: z.array(blockSchema).min(1).max(5000),
  context: z.string().max(6000).default(''),
}).superRefine((request, ctx) => {
  const size = request.blocks.reduce((sum, block) => sum + block.text.length, 0)
  const limit = request.mode === 'chunk' ? 14000 : 180000
  if (size > limit) ctx.addIssue({ code: 'custom', message: 'Text exceeds the review size limit.' })
})

export const aiContextSchema = z.object({ context: z.string().max(6000) })
