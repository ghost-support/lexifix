'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { setPreferences, useSession } from '@/lib/consistency/store'
import type {
  DateFormatPreference,
  EditorialPreferences, SerialCommaPreference, SpellingStandard } from '@/lib/consistency/types'

const SPELLING_OPTIONS: { value: SpellingStandard; label: string }[] = [
  { value: 'british', label: 'British English' },
  { value: 'american', label: 'American English' },
  { value: 'hybrid_ize', label: 'Hybrid, with -ize endings' },
]

const SERIAL_COMMA_OPTIONS: { value: SerialCommaPreference; label: string }[] = [
  { value: 'use', label: 'Use serial comma' },
  { value: 'omit', label: 'Omit serial comma' },
]

const DATE_FORMAT_OPTIONS: { value: DateFormatPreference; label: string; example: string }[] = [
  { value: 'uk', label: 'UK', example: '6 December 2026' },
  { value: 'us', label: 'US', example: 'December 6, 2026' },
]

const NUMBER_RULES: { key: keyof EditorialPreferences['numberRules']; label: string; description: string }[] = [
  { key: 'unitsAsNumerals', label: 'Units as numerals', description: 'Write measurements such as 5 km with numerals.' },
  {
    key: 'spellOutSentenceStart',
    label: 'Spell out numbers that begin a sentence',
    description: 'Write "Twelve participants…" rather than "12 participants…".',
  },
  {
    key: 'flagMixedSentences',
    label: 'Flag mixed number styles',
    description: 'Flag numerals and spelled-out numbers used in one sentence.',
  },
]

const selectClassName =
  'h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

export function PreferencesPanel() {
  const { preferences } = useSession()

  return (
    <Card>
      <CardHeader>
        <CardTitle>House style</CardTitle>
        <CardDescription>Choose the conventions that findings are checked against.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Spelling standard
          <select
            className={selectClassName}
            value={preferences.spelling}
            onChange={(event) =>
              void setPreferences((current) => ({ ...current, spelling: event.target.value as SpellingStandard }))
            }
          >
            {SPELLING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Serial comma</legend>
          {SERIAL_COMMA_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="serial-comma"
                value={option.value}
                checked={preferences.serialComma === option.value}
                onChange={() => void setPreferences((current) => ({ ...current, serialComma: option.value }))}
                className="size-4 accent-primary"
              />
              {option.label}
            </label>
          ))}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Date format</legend>
          {DATE_FORMAT_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="date-format"
                value={option.value}
                checked={preferences.dateFormat === option.value}
                onChange={() => void setPreferences((current) => ({ ...current, dateFormat: option.value }))}
                className="size-4 accent-primary"
              />
              <span>
                {option.label} <span className="text-muted-foreground">({option.example})</span>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Number rules</legend>
          {NUMBER_RULES.map((rule) => (
            <label key={rule.key} className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={preferences.numberRules[rule.key]}
                onChange={(event) =>
                  void setPreferences((current) => ({
                    ...current,
                    numberRules: { ...current.numberRules, [rule.key]: event.target.checked },
                  }))
                }
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="flex flex-col">
                <span className="font-medium">{rule.label}</span>
                <span className="text-muted-foreground">{rule.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </CardContent>
    </Card>
  )
}
