// Import the data directly. The package entry point reads files with Node's fs.
// SCOWL license and credits are distributed in public/wordlist-copyright.txt.
import english10 from 'wordlist-english/english-words-10.json'
import english20 from 'wordlist-english/english-words-20.json'
import english35 from 'wordlist-english/english-words-35.json'
import english40 from 'wordlist-english/english-words-40.json'
import english50 from 'wordlist-english/english-words-50.json'
import english55 from 'wordlist-english/english-words-55.json'
import english60 from 'wordlist-english/english-words-60.json'
import english70 from 'wordlist-english/english-words-70.json'
import american10 from 'wordlist-english/american-words-10.json'
import american20 from 'wordlist-english/american-words-20.json'
import american35 from 'wordlist-english/american-words-35.json'
import american40 from 'wordlist-english/american-words-40.json'
import american50 from 'wordlist-english/american-words-50.json'
import american55 from 'wordlist-english/american-words-55.json'
import american60 from 'wordlist-english/american-words-60.json'
import american70 from 'wordlist-english/american-words-70.json'
import british10 from 'wordlist-english/british-words-10.json'
import british20 from 'wordlist-english/british-words-20.json'
import british35 from 'wordlist-english/british-words-35.json'
import british40 from 'wordlist-english/british-words-40.json'
import british50 from 'wordlist-english/british-words-50.json'
import british55 from 'wordlist-english/british-words-55.json'
import british60 from 'wordlist-english/british-words-60.json'
import british70 from 'wordlist-english/british-words-70.json'

const english = new Set([...english10, ...english20, ...english35, ...english40, ...english50, ...english55, ...english60, ...english70])
const american = new Set([...american10, ...american20, ...american35, ...american40, ...american50, ...american55, ...american60, ...american70])
const british = new Set([...british10, ...british20, ...british35, ...british40, ...british50, ...british55, ...british60, ...british70])
const common = new Set([...english10, ...english20, ...english35, ...english40, ...english50])

// Require both dialects to attest the pair. Never convert arbitrary suffixes.
const changes: [RegExp, string][] = [
  [/is(?=e[ds]?$|ing$|ation|er[s]?$|able$)/, 'iz'],
  [/ys(?=e[ds]?$|ing$)/, 'yz'],
  [/our/, 'or'], [/re(s?)$/, 'er$1'], [/ll(?=ed$|ing$|ers?$)/, 'l'],
  [/ae/, 'e'], [/oe/, 'e'], [/ence(s?)$/, 'ense$1'], [/ogue(s?)$/, 'og$1'],
  [/mme(s?)$/, 'm$1'], [/grey/, 'gray'], [/aluminium/, 'aluminum'],
  [/ageing/, 'aging'], [/judgement/, 'judgment'], [/manoeuv/, 'maneuv'],
]

export const variants = new Map<string, { uk: string; us: string; ize: boolean }>()
for (const uk of british) {
  for (const [pattern, replacement] of changes) {
    const us = uk.replace(pattern, replacement)
    if (uk === us || !american.has(us)) continue
    const pair = { uk, us, ize: replacement === 'iz' }
    variants.set(uk, pair)
    variants.set(us, pair)
    break
  }
}

// Only propose a unique common neighbour. Unknown technical terms and names
// are not errors just because a general English dictionary omits them.
export function possibleTypo(word: string): string | null {
  if (word.length < 5 || word.length > 22 || english.has(word) || british.has(word) || american.has(word)) return null
  if (word.endsWith('es') && english.has(word.slice(0, -2))) return null
  const candidates = new Set<string>()
  function consider(candidate: string) {
    if (common.has(candidate)) candidates.add(candidate)
  }
  for (let i = 0; i <= word.length; i++) {
    const left = word.slice(0, i)
    const right = word.slice(i)
    consider(left + right.slice(1))
    if (right.length > 1) consider(left + right[1] + right[0] + right.slice(2))
    for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
      consider(left + letter + right)
      if (right) consider(left + letter + right.slice(1))
    }
    if (candidates.size > 1) return null
  }
  return candidates.values().next().value ?? null
}
