/**
 * Search matching and ranking for a game's reference: the pure half of
 * search, so every matcher on a site (a browser index, a server walk over the
 * whole corpus) decides a match and ranks it the same way. A result that sits
 * first in one and fifth in the other is a bug nobody can see from either side.
 *
 * The rules: the query tokenisation (a question cut back to the words that
 * name something), the AND-of-tokens rule with its name-only typo forgiveness,
 * word forms, and the name-priority score tiers. A caller passes
 * {@link scoreSearchMatch} the facts it has; the optional ones (description,
 * matched fields, kind) are for a matcher that knows them.
 *
 * What a game adds is data, in {@link SearchRanking}: the aliases its readers
 * type for a rule, and a boost for the kinds that are the rules.
 *
 * No dependencies, so a browser bundle pays only for these functions.
 */

/**
 * True when `token` is within edit distance 1 of `word` (insert, delete, or
 * substitute one character). Two-pointer scan — no DP table, O(len) time.
 *
 * The canonical typo-tolerance primitive, used through
 * {@link matchSearchTokens}.
 */
function withinEditDistance1(token: string, word: string): boolean {
  const lenDiff = token.length - word.length
  if (lenDiff < -1 || lenDiff > 1) return false
  // Walk both strings past the common prefix, then compare the remainder
  // according to which edit (substitute / insert / delete) could reconcile.
  let i = 0
  while (i < token.length && i < word.length && token[i] === word[i]) i++
  if (i === token.length && i === word.length) return true // identical
  if (lenDiff === 0) return token.slice(i + 1) === word.slice(i + 1) // substitute
  if (lenDiff === 1) return token.slice(i + 1) === word.slice(i) // delete from token
  return token.slice(i) === word.slice(i + 1) // insert into token
}

/**
 * True when `token` is one slip from `word`: one character dropped, added or
 * changed (a letter one short or one over is that: "lanten",
 * "lanttern"), or two neighbours swapped ("latnern", "lantenr"). The typo
 * forgiveness every matcher shares. It judges two words alone: the caller
 * keeps short tokens (under {@link TYPO_MIN_TOKEN_LENGTH}) and values with a
 * digit out, as {@link matchSearchTokens} does, or "hp" is one slip from "ac".
 */
export function searchOneSlipAway(token: string, word: string): boolean {
  if (withinEditDistance1(token, word)) return true
  if (token.length !== word.length) return false
  let i = 0
  while (i < token.length && token[i] === word[i]) i++
  return (
    i < token.length - 1 &&
    token[i] === word[i + 1] &&
    token[i + 1] === word[i] &&
    token.slice(i + 2) === word.slice(i + 2)
  )
}

/** Minimum token length before typo (one-slip) matching applies. */
const TYPO_MIN_TOKEN_LENGTH = 4

/** A typo-assisted match loses this much: a typo of the whole name (30) ends under the 20 tier. */
const TYPO_PENALTY = 15

/**
 * A typo of the whole name ("glwo" → Glow): 15 once the penalty is off, under
 * the lowest literal name tier (20) and over a hit in the prose alone.
 */
const TYPO_NAME_SCORE = 30

/**
 * A normalised query: its words, and the same words as one string. A question's
 * filler ("how does foraging work") is left out of both, and a whole question
 * ("what happens when my lantern hits 0 oil") is cut back to its key words;
 * `rawQuery` is the whole query, lowered and with its bracketed numbers
 * opened ("Glow (3)?" as "glow 3?"), set only when something was left out.
 * Names are matched as ASCII letters and digits: an accented letter splits a
 * name word ("café" as "caf"), so a game with accented names lists the plain
 * spelling as an alias.
 */
export type SearchQuery = {
  loweredQuery: string
  tokens: string[]
  rawQuery?: string
  /** Set when the query reads as a whole question ("is it on edge?"). */
  question?: true
}

/**
 * The words of a question that name nothing. They are dropped only while a
 * word that does name something is left ("the works" keeps both).
 */
const FILLER_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'can',
  'do',
  'does',
  'for',
  'how',
  'i',
  'in',
  'is',
  'it',
  'my',
  'of',
  'on',
  'the',
  'to',
  'what',
  'when',
  'where',
  'which',
  'why',
  'work',
  'works',
  'you',
  'your'
])

/** How a question opens: with one of these, a query of several words is read as a question. */
const QUESTION_OPENERS = new Set([
  'are',
  'can',
  'could',
  'do',
  'does',
  'how',
  'if',
  'is',
  'should',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will'
])

/** The verbs a question asks with, never a rule's name. */
const ASKING_VERBS = new Set(['happen', 'happens', 'mean', 'means', 'need'])

/** After an opener these make a name ("Will of the Ancients"), not a question. */
// Not the articles: "does the glow worm hit hard" is still a question.
const NAME_JOINERS = new Set(['and', 'for', 'in', 'o', 'of', 'on', 'to'])

/** A question is this many words or more: "what is glow" is still a name with filler. */
const QUESTION_MIN_WORDS = 4

/**
 * The words a whole question spends on asking ("what HAPPENS when my lantern
 * HITS 0 oil"): dropped from a question alone, since several are a rule's own
 * words in a short query ("hit sparks", "get up").
 *
 * A known limit: a rule named by one of these alone ("Hit") is not
 * found by a question that names something more ("how do i hit a moth?");
 * the reader's shorter search ("hit") finds it.
 */
const QUESTION_WORDS = new Set([
  'am',
  'could',
  'at',
  'be',
  'been',
  'by',
  'did',
  'from',
  'get',
  'gets',
  'go',
  'goes',
  'happen',
  'happens',
  'has',
  'have',
  'hit',
  'hits',
  'if',
  'into',
  'me',
  'mean',
  'means',
  'many',
  'much',
  'need',
  'reach',
  'reaches',
  'should',
  'that',
  'there',
  'this',
  'was',
  'we',
  'who',
  'will',
  'with',
  'would'
])

const SENTENCE_MARKS = '?!,;:.'
/** Quotes and brackets around a word ('"glow"', "(glow)") are the sentence's too. */
const OPENING_MARKS = '"\'([{\u201c\u2018'
const CLOSING_MARKS = '"\')]}\u201d\u2019'

/**
 * A word without the sentence marks it ends on and the quotes or brackets
 * round it. A loop, not a pattern: a pattern backtracks on a long run of marks.
 */
function withoutSentenceMarks(word: string): string {
  let start = 0
  while (start < word.length && OPENING_MARKS.includes(word[start] as string)) start++
  let end = word.length
  while (
    end > start &&
    (SENTENCE_MARKS.includes(word[end - 1] as string) ||
      CLOSING_MARKS.includes(word[end - 1] as string))
  ) {
    end--
  }
  return word.slice(start, end)
}

/** A query word without a possessive or a contraction's "'s": "lantern's" as "lantern", "what's" as "what". */
function withoutPossessive(word: string): string {
  return word.endsWith("'s") || word.endsWith('\u2019s') ? word.slice(0, -2) : word
}

/** "x (3)" as "x 3". The spaces before a bracket go by `trimEnd`, not `\s*`: a pattern backtracks on a long run of spaces. */
function unbracketNumbers(text: string): string {
  const parts = text.split(/\((\d+)\)/)
  let out = parts[0] as string
  for (let i = 1; i < parts.length; i += 2) {
    const after = parts[i + 1] as string
    // A space after the number too, where a word follows straight on ("glow(3)worm").
    out = `${out.trimEnd()} ${parts[i]}${/^[\p{L}\p{N}]/u.test(after) ? ' ' : ''}${after}`
  }
  return out
}

/** Whether a word holds a letter or a digit, in any script. */
function hasLetterOrDigit(word: string): boolean {
  return /[\p{L}\p{N}]/u.test(word)
}

/**
 * Typeset marks as typed ones: a book's curly apostrophe and quotes and its
 * dashes read as ' " and -, so "Keeper’s Lamp" and "keeper's lamp" are one.
 */
function plainMarks(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-')
}

/** The longest query read, in characters. */
const MAX_QUERY_LENGTH = 200

/** Normalise a raw query, or `null` when it is blank (a blank query matches nothing). */
export function tokenizeSearchQuery(query: string): SearchQuery | null {
  // A value in brackets is the value as a book prints it: "Bright (3)" and
  // "bright(3)" are "bright 3". Only a number: a name's own brackets stay.
  // A search box query, not a document: past this length the rest is dropped,
  // so no reading of it costs more than a short one.
  // Cut by code units first (two per code point at most), so a pasted book costs no more.
  const head = query.trimStart().slice(0, MAX_QUERY_LENGTH * 2)
  const lowered = unbracketNumbers(
    plainMarks(Array.from(head.trimEnd()).slice(0, MAX_QUERY_LENGTH).join('')).toLowerCase()
  ).trim()
  if (!lowered) return null
  const words = lowered.split(/\s+/)
  // Runs of spaces are one: "lamp  oil" is the name "lamp oil".
  const rawQuery = words.join(' ')
  // A question mark or a comma is the sentence's, not the word's; a word of
  // marks alone ("—") names nothing.
  const bare = words
    .map(word => withoutPossessive(withoutSentenceMarks(withoutPossessive(word))))
    .filter(hasLetterOrDigit)
  if (bare.length === 0) return null
  // A whole question is cut back to the words that name something.
  const last = words[words.length - 1] as string
  const question =
    bare.length >= QUESTION_MIN_WORDS &&
    // The question mark as typed, even past the 200-character cut (within twice it).
    (last.includes('?') ||
      head.trimEnd().endsWith('?') ||
      (QUESTION_OPENERS.has(bare[0] as string) && !NAME_JOINERS.has(bare[1] as string)))
  const named = bare.filter(
    word => !FILLER_WORDS.has(word) && !(question && QUESTION_WORDS.has(word))
  )
  // A query of filler alone ("the works?") keeps its words, without the marks.
  // A question of asking words alone keeps the ones that may name a rule
  // ("what does reach mean?" as "reach"), not its asking verbs.
  const unfilled = bare.filter(word => !FILLER_WORDS.has(word) && !ASKING_VERBS.has(word))
  const kept = named.length > 0 ? named : unfilled.length > 0 ? unfilled : bare
  const cut: SearchQuery =
    kept.join(' ') === rawQuery
      ? { loweredQuery: rawQuery, tokens: kept }
      : { loweredQuery: kept.join(' '), tokens: kept, rawQuery }
  return question ? { ...cut, question: true } : cut
}

/** The shortest stem a word form is cut back to. */
const STEM_MIN_LENGTH = 4

/**
 * A word with its ending cut back, so one form finds another: "foraging" and
 * "foraged" find "forage", "overburning" finds "Overburn", "abilities" finds
 * "ability". Matching is by substring, so the stem needs no ending put back.
 * A word too short to cut, or with no such ending, is returned as it is.
 */
export function searchWordStem(word: string): string {
  // "carried" as "carry".
  if (word.endsWith('ied') && word.length - 3 >= 2) return `${word.slice(0, -3)}y`
  for (const ending of ['ing', 'ies', 'ed', 'es', 's']) {
    if (!word.endsWith(ending)) continue
    // A word's own s is no plural: "glass", "status", "basis".
    if (ending === 's' && (word.endsWith('ss') || word.endsWith('us') || word.endsWith('is'))) {
      return word
    }
    const stem = word.slice(0, -ending.length)
    // -es is the plural's whole ending only after x, z, ch, sh or ss ("boxes" as "box");
    // elsewhere the e is the word's own: "planes" as "plane", "cases" as "case".
    if (ending === 'es' && !/(?:x|z|ch|sh|ss)$/.test(stem)) continue
    // A doubled letter before -ing or -ed is the spelling's: "stunned" as "stun".
    const last = stem[stem.length - 1]
    if (
      (ending === 'ing' || ending === 'ed') &&
      stem.length > STEM_MIN_LENGTH &&
      last === stem[stem.length - 2] &&
      !'aeiousl'.includes(last as string)
    ) {
      return stem.slice(0, -1)
    }
    // -ies is a -y word's plural at any length: "abilities" as "ability", never "species" as "spec".
    if (ending === 'ies' && stem.length >= 2) return `${stem}y`
    if (stem.length >= STEM_MIN_LENGTH) return stem
    // A short stem that dropped its e: "moving" as "move", "fired" as "fire" (consonant, vowel, consonant).
    if (
      (ending === 'ing' || ending === 'ed') &&
      stem.length === STEM_MIN_LENGTH - 1 &&
      isCvc(stem)
    ) {
      return `${stem}e`
    }
    // -ed after x is the whole ending: "fixed" as "fix".
    if (ending === 'ed' && stem.length >= STEM_MIN_LENGTH - 1 && stem.endsWith('x')) return stem
    // -es after x, z, ch or sh is the plural's whole ending: "boxes" as "box".
    if (ending === 'es' && stem.length >= STEM_MIN_LENGTH - 1 && /(?:x|z|ch|sh|ss)$/.test(stem)) {
      return stem
    }
  }
  return word
}

/**
 * A word as one form of it, for comparing two words: its stem without a
 * final "e" or "y" past the shortest stem, so "forage" and "foraging" are
 * one ("forag"), as are "ability" and "abilities" ("abilit"). Compared whole, never matched as a substring.
 */
export function searchWordForm(word: string): string {
  let form = searchWordStem(word)
  // A three-letter root, compared whole so it is safe here: "oils" as "oil",
  // "hitting" and "running" as "hit" and "run".
  if (
    form === word &&
    /^[a-z]{3}s$/.test(word) &&
    !/(?:ss|us|is|as|ws)$/.test(word) &&
    !NOT_PLURALS.has(word)
  ) {
    return word.slice(0, -1)
  }
  const short = /^([a-z]{2}([b-df-hj-km-np-rtv-z]))\2(?:ing|ed)$/.exec(word)
  if (short) return short[1] as string
  // Only past the shortest stem, so "fire" and "fir" stay two words.
  if (form.length > STEM_MIN_LENGTH && (form.endsWith('e') || form.endsWith('y'))) {
    form = form.slice(0, -1)
  }
  // Then a doubled last letter is one, as searchWordStem leaves it: "bluff" and
  // "bluffing" as "bluf", while a short word keeps both ("carry" is "carr", never "car").
  const last = form[form.length - 1]
  return form.length > STEM_MIN_LENGTH &&
    last === form[form.length - 2] &&
    // An l too ("controlled" and "control" as "control"), never an s.
    !'aeious'.includes(last as string)
    ? form.slice(0, -1)
    : form
}

/** Four-letter words whose s is their own, never a plural. */
const NOT_PLURALS = new Set(['odds', 'lens', 'this', 'thus', 'plus'])

/** A consonant, a vowel, a consonant ("mov", "fir"): a stem that lost a final e. */
function isCvc(stem: string): boolean {
  const vowel = (ch: string | undefined) => ch !== undefined && 'aeiou'.includes(ch)
  return !vowel(stem[0]) && vowel(stem[1]) && !vowel(stem[2]) && !'wxy'.includes(stem[2] as string)
}

/** A name with nothing but its letters and digits: "glow-worm" as "glowworm". */
export function searchSquashedName(nameText: string): string {
  return plainMarks(nameText)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

/**
 * What a game adds to the ranking. Both are data the game keeps, never a
 * field of its rules text.
 */
export interface SearchRanking {
  /**
   * What a reader types for a rule other than its name (a stat's
   * abbreviation as the sheets print it, a phrase said at the table: "who
   * goes first"), by the LOWERED name of the entity it finds: build it with
   * {@link searchAliasTable}. A whole query equal to one ranks just under an
   * exact name, so the page it names leads.
   */
  readonly aliases?: SearchAliasTable
  /**
   * Points by kind (`SearchMatchFacts.kind`) for the kinds that ARE the
   * rules, so on a query that matched prose alone ("turn order") they come
   * ahead of the entities whose text happens to hold the words. At most 4
   * counts, and only under the name-prefix tier.
   */
  readonly kindBoost?: Readonly<Record<string, number>>
}

/** A name as an alias table keys it: typed marks, lowered, one space between words. */
function aliasKey(name: string): string {
  return plainMarks(name).toLowerCase().trim().split(/\s+/).join(' ')
}

/** An alias as a query reads it: lowered, one space between words, no marks. */
function searchAliasText(alias: string): string {
  return unbracketNumbers(plainMarks(alias).toLowerCase())
    .trim()
    .split(/\s+/)
    .map(withoutSentenceMarks)
    .filter(hasLetterOrDigit)
    .join(' ')
}

/** Aliases by lowered entity name, each lowered. */
export type SearchAliasTable = Readonly<Record<string, readonly string[]>> & {
  readonly [aliasTable]: true
}

/** Only {@link searchAliasTable} makes a table, so every key and alias in one is lowered. */
declare const aliasTable: unique symbol

/** Aliases as a game prints them (`{ 'Hit Sparks': ['HS'] }`), lowered for matching. */
export function searchAliasTable(
  asPrinted: Readonly<Record<string, readonly string[]>>
): SearchAliasTable {
  // No prototype, so a name that lowers to "__proto__" is a key like any other.
  const table: Record<string, string[]> = Object.create(null)
  for (const [name, aliases] of Object.entries(asPrinted)) {
    const key = aliasKey(name)
    // Two names that lower alike share one entry: neither loses its aliases.
    const known = Object.hasOwn(table, key) ? (table[key] ?? []) : []
    // Spaced as a query is: one space between words, none at the ends.
    // An alias of marks alone is no alias: as '' it would match every query.
    const spaced = aliases.map(alias => searchAliasText(alias)).filter(alias => alias !== '')
    table[key] = [...known, ...spaced]
  }
  return Object.assign(Object.create(null) as SearchAliasTable, table)
}

const NO_ALIASES: SearchAliasTable = searchAliasTable({})

/** The aliases of the entity of this lowered name, or none. */
export function searchAliases(
  nameText: string,
  aliases: SearchAliasTable = NO_ALIASES
): readonly string[] {
  // Keyed as searchAliasTable keys it, so "keeper’s  lamp" finds "keeper's lamp".
  const key = aliasKey(nameText)
  return Object.hasOwn(aliases, key) ? (aliases[key] ?? []) : []
}

/**
 * A phrase cut back to the words that name something, as a whole question
 * is: "my lantern hits 0 oil" and "what happens when my lantern hits 0 oil"
 * are both "lantern 0 oil". A phrase that keeps fewer than two such words is compared as
 * it is typed ("who goes first" keeps only "first").
 */
function spokenKey(text: string): string {
  const named = text
    .split(/\s+/)
    .map(withoutSentenceMarks)
    .filter(word => word && !FILLER_WORDS.has(word) && !QUESTION_WORDS.has(word))
  return named.length >= 2 ? named.join(' ') : ''
}

/** Whether one of the queries is an alias of this name, as typed or as a phrase's key words. */
function saysAlias(nameText: string, queries: readonly string[], table: SearchAliasTable): boolean {
  const aliases = searchAliases(nameText, table)
  if (aliases.length === 0) return false
  if (queries.some(q => aliases.includes(q) || aliases.includes(withoutSentenceMarks(q)))) {
    return true
  }
  const keys = new Set(queries.map(spokenKey).filter(Boolean))
  return keys.size > 0 && aliases.some(alias => keys.has(spokenKey(alias)))
}

/** The most a kind's boost adds: under the gap between two name tiers. */
const KIND_BOOST_MAX = 4

/**
 * Every tier a name can reach, low to high; a refinement never crosses one.
 * 15 is a slipped whole name (30 less the penalty): a prose hit stays under it.
 */
const SCORE_TIERS: readonly number[] = [15, 20, 25, 30, 50, 80, 82, 85, 90, 95, 96, 97, 98, 99, 100]

/** A kind's boost applies under this score: the name-prefix tier and above stand as they are. */
const KIND_BOOST_UNDER = 50

/**
 * Whether a question ends on this name's words ("where is the glow worm?"
 * for Glow-Worm). A name of filler or a question's own words alone ("Work")
 * names nothing a question asks for.
 */
function endsOnName(typed: string, nameText: string, tokens: readonly string[]): boolean {
  const words = searchNameWords(nameText)
  if (words.every(word => FILLER_WORDS.has(word) || QUESTION_WORDS.has(word))) return false
  // A one-word name ends a question only when it is all the question names:
  // "where is the glow worm?" is not asking for Worm.
  // Words, not tokens: "glow-worm" is two.
  const asked = searchNameWords(tokens.filter(token => !isNumber(token)).join(' '))
  if (words.length < 2 && asked.length > 1) return false
  // A value after the name is the name's ("is hit sparks 3?"), and the
  // question's asking words after it are the question's ("my hit sparks reach 0").
  const said = searchNameWords(typed)
  const trailing = (word: string) =>
    isNumber(word) || QUESTION_WORDS.has(word) || FILLER_WORDS.has(word)
  // Tried before each word is let go, so a name's own last word stays
  // ("a critical hit?" ends on Critical Hit before it ends on Critical).
  const name = ` ${words.join(' ')}`
  while (said.length > 0) {
    if (` ${said.join(' ')}`.endsWith(name)) return true
    if (!trailing(said[said.length - 1] as string)) return false
    said.pop()
  }
  return false
}

/** The lowered name split into words — what typo forgiveness is measured against. */
export function searchNameWords(nameText: string): string[] {
  // A possessive's "'s" is no word: "keeper's lamp" is keeper, lamp (as a query's tokens are).
  return plainMarks(nameText)
    .toLowerCase()
    .replace(/'s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/**
 * Does every token land? AND semantics: each token must either appear
 * literally (`hasLiteral` — the caller knows what it is matching against), or,
 * for a token of {@link TYPO_MIN_TOKEN_LENGTH}+ characters, be one slip away
 * ({@link searchOneSlipAway}) from a word of the NAME ("lantren" → "Lantern").
 * Typo forgiveness is name-only on purpose: fuzzy-matching prose turns every
 * query into noise.
 *
 * `hasLiteral` is a substring test over one lowered haystack of the entry's
 * searchable text whose words are split by single spaces, with one in front,
 * so that `hasLiteral(' ' + word)` asks whether a word starts there:
 * `' ' + searchNameWords(text).join(' ')` is one such haystack. Build it the
 * same way in every matcher on a site, or two of them can disagree.
 */
export function matchSearchTokens(
  tokens: readonly string[],
  nameWords: readonly string[],
  hasLiteral: (token: string) => boolean
): { matches: boolean; usedTypo: boolean } {
  let usedTypo = false
  // A number after the whole name is the name's value as the game prints it
  // ("bright 3" for Bright): the entry's text is not asked for it.
  // How many leading tokens spell the name, its punctuation aside ("glow-worm 3"), or -1.
  const run = (words: readonly string[]) => {
    const name = words.join('')
    if (name === '') return -1
    let spelled = ''
    for (const [i, token] of tokens.entries()) {
      const part = searchSquashedName(token)
      // A word with no letters the name is spelled in is no part of it.
      if (part === '') return -1
      spelled += part
      if (spelled === name) return i + 1
      if (!name.startsWith(spelled)) return -1
    }
    return -1
  }
  // The name without its filler, as a question's tokens are ("rules road 3").
  const named = Math.max(run(nameWords), run(nameWords.filter(word => !FILLER_WORDS.has(word))))
  // A question may cut a name's asking word ("hit sparks reach 0" as "sparks 0"):
  // where the other tokens are the name, but for its asking words, a number is its value too.
  const words = tokens.filter(token => !isNumber(token))
  // A value comes after the name's words, never before or among them ("7 glow", "glow 3 worm").
  const lastWord = tokens.findLastIndex(token => !isNumber(token))
  const valued =
    words.length > 0 &&
    words.every(token => nameWords.includes(token)) &&
    nameWords.every(
      word => words.includes(word) || QUESTION_WORDS.has(word) || FILLER_WORDS.has(word)
    )
  for (const [i, token] of tokens.entries()) {
    if (hasLiteral(token)) continue
    // A token joined by marks ("on-edge", "str/dex") lands when each part does,
    // as the haystack holds its words apart.
    const parts = token.split(/[^a-z0-9]+/).filter(Boolean)
    if (
      parts.length > 1 &&
      parts.every(part => matchSearchTokens([part], nameWords, hasLiteral).matches)
    ) {
      continue
    }
    // A token that spells part of the name ("glow-worm" for Glow Worm) is the name.
    if (named >= 0 && i < named) continue
    // Numbers straight after the name only ("glow worm 3" is not Glow's value).
    const afterName = named >= 0 && i >= named && tokens.slice(named, i).every(isNumber)
    if (isNumber(token) && (afterName || (valued && i > lastWord))) continue
    // Another form of the word ("foraging" for "forage", "grapple" for "grappling").
    // A root under four letters must be a whole word of the name: "hit" in "white" is not.
    const whole = (part: string) =>
      part.length >= STEM_MIN_LENGTH ? hasLiteral(part) : nameWords.includes(part)
    // A whole word: one of the name's, or
    const wholeWord = (part: string) =>
      // a word that starts where the haystack's words start ("your ally;" holds " ally").
      nameWords.includes(part) || hasLiteral(` ${part}`)
    const stem = searchWordStem(token)
    // A -y stem rebuilt from -ies/-ied ("allies" as "ally") is a whole word, never
    // a piece of one: "ally" is not in "usually".
    const rebuilt = /(?:ies|ied)$/.test(token) && stem.endsWith('y')
    if (stem !== token && (rebuilt ? wholeWord(stem) : whole(stem))) continue
    // The word's form, a short root included ("oils" for "oil"). A rebuilt stem
    // already had its one chance: its form ("stor" from "stories") is no word.
    const form = searchWordForm(token)
    if (
      !rebuilt &&
      form !== token &&
      form.length >= STEM_MIN_LENGTH - 1 &&
      formLands(token, form, whole)
    )
      continue
    // A plain -s plural of a word the stem rules spell otherwise ("zombies" for "zombie").
    if (
      token.endsWith('s') &&
      !/(?:ss|us|is)$/.test(token) &&
      token.length > STEM_MIN_LENGTH &&
      hasLiteral(token.slice(0, -1))
    ) {
      continue
    }
    // -es after one s may be the whole ending, or not: "buses" is "bus", "cases" is "case".
    if (token.endsWith('ses') && !token.endsWith('sses') && whole(token.slice(0, -2))) continue
    // A doubled letter the stem kept ("runn" for "running" finds "run").
    const undoubled = stem.slice(0, -1)
    if (
      stem !== token &&
      undoubled.length >= STEM_MIN_LENGTH - 1 &&
      stem[stem.length - 1] === stem[stem.length - 2] &&
      whole(undoubled)
    ) {
      continue
    }
    const bare = bareForm(token)
    if (bare !== stem && formLands(token, bare, hasLiteral)) continue
    if (
      token.length >= TYPO_MIN_TOKEN_LENGTH &&
      // A value is never a slip: "1235" is not "1234", nor "lvl11" "lvl10".
      !hasDigit(token) &&
      // Never one slip from a name's filler: "then" is not "the".
      // nor from a short word: "fire" is not "fir", "glow" not "low".
      nameWords.some(
        word =>
          !FILLER_WORDS.has(word) &&
          word.length >= TYPO_MIN_TOKEN_LENGTH &&
          searchOneSlipAway(token, word)
      )
    ) {
      usedTypo = true
      continue
    }
    return { matches: false, usedTypo: false }
  }
  return { matches: true, usedTypo }
}

/**
 * Does a word's form land in `has`? A form that lost the stem's final e
 * ("plan" from "planes", "spin" from "spines") lands only as a word that ends
 * there or goes on as the stem's own did (+e, +ing, +ed: "foraging" for
 * "forages"), never inside another word ("explanation", "spinning").
 */
function formLands(token: string, form: string, has: (part: string) => boolean): boolean {
  const stem = searchWordStem(token)
  if (stem.endsWith('e') && form === stem.slice(0, -1)) {
    return ['e', 'ing', 'ed'].some(ending => has(`${form}${ending}`))
  }
  return has(form)
}

/**
 * A word without its ending or a final "e", when what is left is still a word
 * ("grapple" as "grappl", found in "grappling"); a short word stays whole, so
 * "move" is never the stub "mov" of "removal".
 */
function bareForm(word: string): string {
  const form = searchWordForm(word)
  return form.length > STEM_MIN_LENGTH ? form : searchWordStem(word)
}

/** A token with a digit in it: a value, never put right as a slip. */
function hasDigit(token: string): boolean {
  return [...token].some(ch => ch >= '0' && ch <= '9')
}

/** A token that is a number and nothing else. */
function isNumber(token: string): boolean {
  return token !== '' && [...token].every(ch => ch >= '0' && ch <= '9')
}

/**
 * The name, then more words ("lantern oil", "bright 3"): the thing named leads the
 * looser hits. Under an exact name and its looser readings, over a prefix.
 */
const NAME_THEN_WORDS_SCORE = 80

/**
 * The whole name in another form of its words ("forage" for Foraging,
 * "overburns" for Overburn): the thing asked for, just said differently.
 * Over the name with more words after it, so "glow worms" finds Glow-Worm
 * before Glow; under the looser spellings of the whole name.
 */
const WORD_FORM_NAME_SCORE = 82

/** The query is the name, word for word, each in some form of it. */
function sameWordForms(
  tokens: readonly string[],
  nameText: string,
  droppedFiller: boolean
): boolean {
  const words = searchNameWords(nameText)
  // A query without its filler is compared with the name without its own
  // ("rule of the road" as "rule road" for Rules of the Road).
  const named = words.filter(word => !FILLER_WORDS.has(word))
  const same = (nameWords: readonly string[]) =>
    tokens.length === nameWords.length &&
    tokens.every((token, i) => {
      const bare = withoutSentenceMarks(token)
      const word = searchWordForm(nameWords[i] as string)
      // A plain -s plural too ("zombies" for Zombie, where -ies reads as -y).
      const name = nameWords[i] as string
      // Two words that are each their own stem are one only when spelled alike:
      // "spin" is not "spine", though the forms meet.
      const ownStems =
        bare !== name && searchWordStem(bare) === bare && searchWordStem(name) === name
      return (
        (!ownStems && searchWordForm(bare) === word) ||
        (bare.endsWith('s') &&
          !NOT_PLURALS.has(bare) &&
          !/(?:ss|us|is)$/.test(bare) &&
          searchWordForm(bare.slice(0, -1)) === word)
      )
    })
  return same(words) || (droppedFiller && named.length !== words.length && same(named))
}

/**
 * A query without its sentence marks and, with `dropFiller`, its filler
 * words, keeping a question's own words ("what is hit sparks?" as "hit sparks").
 */
function reading(query: string, dropFiller: boolean): string {
  return query
    .split(' ')
    .map(withoutSentenceMarks)
    .filter(word => hasLetterOrDigit(word) && !(dropFiller && FILLER_WORDS.has(word)))
    .join(' ')
}

/**
 * The name, in another reading of the query or as the words a question ends
 * on: 95 plus one a name word (up to four), so under the name as typed and
 * over an alias.
 */
const EXACT_READING_SCORE = 95

/** What a matcher knows about one hit. The optional facts are for a matcher that has them. */
export type SearchMatchFacts = SearchQuery & {
  /** The entity name, lowered. */
  nameText: string
  /** Whether {@link matchSearchTokens} needed typo forgiveness. */
  usedTypo: boolean
  /** The entity description, lowered — a whole-query hit there earns +10. */
  descriptionText?: string
  /** How many distinct fields held a token — +5 each. */
  matchedFieldCount?: number
  /** The entity's kind: the rules' own kinds rank ahead on equal terms (`SearchRanking.kindBoost`). */
  kind?: string
  /**
   * A table or block printed inside another entry: it loses one point and
   * takes no kind boost, so it never ranks ahead as a rule.
   */
  embedded?: boolean
}

/** A token as a name word, literally or one slip away. */
function slipsTo(token: string, word: string): boolean {
  return token.length >= TYPO_MIN_TOKEN_LENGTH && !hasDigit(token)
    ? searchOneSlipAway(token, word)
    : token === word
}

/**
 * What a typo-assisted match earns from the name: the query is the whole
 * name, word for word, each as typed or one slip away. A slip in one word of
 * a longer name earns nothing, so it stays under every literal hit.
 */
function typoNameScore(tokens: readonly string[], nameText: string): number {
  const words = searchNameWords(nameText)
  const whole = (nameWords: readonly string[]) =>
    tokens.length === nameWords.length && tokens.every((t, i) => slipsTo(t, nameWords[i] as string))
  // The name without its filler too, as a question's tokens are ("rulez road").
  return whole(words) || whole(words.filter(word => !FILLER_WORDS.has(word))) ? TYPO_NAME_SCORE : 0
}

/** The edits between two words, neighbours swapped counting one; `limit + 1` once past the limit. */
function slipDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let before: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(
        (row[j] as number) + 1,
        (next[j - 1] as number) + 1,
        (row[j - 1] as number) + cost
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, (before[j - 2] as number) + 1)
      }
      next.push(best)
    }
    before = row
    row = next
  }
  return Math.min(row[b.length] as number, limit + 1)
}

/** A word this long may be two slips from the name it meant; a shorter one, one. */
const TWO_SLIPS_MIN_LENGTH = 6

/**
 * "Did you mean": the query with each word no name holds put right from the
 * names' own words, or `null` when every word is known or none is close. It
 * is the query's key words only: a question's filler is not put back.
 * Its words are the names' only, so a word that lives in prose alone reads
 * as unknown: call it only when the query found nothing, and offer it only
 * if the suggestion finds something.
 */
export function suggestSearchQuery(query: string, names: readonly string[]): string | null {
  const parsed = tokenizeSearchQuery(query)
  if (!parsed) return null
  const vocabulary = new Set<string>()
  for (const name of names) {
    for (const word of searchNameWords(name.toLowerCase())) vocabulary.add(word)
  }
  const known = (token: string) =>
    vocabulary.has(token) ||
    vocabulary.has(searchWordForm(token)) ||
    vocabulary.has(searchWordStem(token)) ||
    vocabulary.has(bareForm(token))
  // A number or a short word is never put right, so it never joins its neighbour:
  // "glow 3" keeps its value.
  const joinable = (token: string) => token.length >= TYPO_MIN_TOKEN_LENGTH && !hasDigit(token)
  let changed = false
  // A word no name holds and none is close to: only a join can put it right.
  const stranded = (token: string) => !known(token) && closestWord(token, vocabulary) === undefined
  // A name split in two and slipped ("glow wrom" for Glowworm): the pair is
  // put right as one word, where neither of the two is a name's, or where one
  // is and the other can't be put right alone ("rail gunn" for Railgun, beside
  // a Rail Rifle). A slip that can be fixed alone is ("glow strom": Storm).
  const tokens: string[] = []
  for (let i = 0; i < parsed.tokens.length; i++) {
    const token = parsed.tokens[i] as string
    const next = parsed.tokens[i + 1]
    const pairs =
      next !== undefined &&
      joinable(token) &&
      joinable(next) &&
      ((!known(token) && !known(next)) || stranded(token) || stranded(next))
    if (pairs) {
      const joined = closestWord(`${token}${next}`, vocabulary)
      if (joined) {
        tokens.push(joined)
        changed = true
        i++
        continue
      }
    }
    tokens.push(token)
  }
  const words = tokens.map(token => {
    if (token.length < TYPO_MIN_TOKEN_LENGTH || hasDigit(token)) return token
    if (known(token)) return token
    const best = closestWord(token, vocabulary)
    if (best === undefined) return token
    changed = true
    return best
  })
  return changed ? words.join(' ') : null
}

/** The name word within a slip or two of `token` (`TWO_SLIPS_MIN_LENGTH`), the one opening as it does on a tie. */
function closestWord(token: string, vocabulary: ReadonlySet<string>): string | undefined {
  const limit = token.length >= TWO_SLIPS_MIN_LENGTH ? 2 : 1
  let best: string | undefined
  let bestDistance = limit + 1
  for (const word of vocabulary) {
    if (word.length < TYPO_MIN_TOKEN_LENGTH) continue
    const distance = slipDistance(token, word, limit)
    // On a tie, the word that opens as the typed one does.
    const closer =
      distance < bestDistance ||
      (distance === bestDistance &&
        distance <= limit &&
        word[0] === token[0] &&
        best?.[0] !== token[0])
    if (closer) {
      best = word
      bestDistance = distance
    }
  }
  return best
}

/**
 * The relevance score of a hit. Higher ranks first; a typo-assisted hit
 * with no name tier can score under 0 and is still a match.
 *
 * Name-priority tiers, first that applies: exact name 100, name prefix 50,
 * whole query inside the name 25, every token inside the name ("long lamp" →
 * "Long Hooded Lamp") 20. Then the refinements, which a caller without
 * per-field data simply omits: +10 for the whole query in the description, +5
 * per matched field. A typo-assisted match loses 15; before that a typo of
 * the whole name earns 30, so a slipped name ("glwo" → Glow) ranks under
 * every literal name tier and over a hit in the prose alone.
 *
 * The query as typed is the name 100; another reading of it (without its
 * filler, or cut back to its key words), or the end of a question, or every
 * typed word, filler too, in some form of the name's ("work order" for Work
 * Orders), is the name 96 to 99, the longer name higher. The other name tiers
 * are tried on the query as typed and cut back. Under them, the looser readings of a name: the
 * query is one of the entity's aliases 90 ("hs" → Hit Sparks), the name
 * without its punctuation 85 ("glowworm" → Glow-Worm), the whole name in
 * another form 82 ("forage" → Foraging, "glow worms" → Glow-Worm), the name
 * with more words after it 80 ("lantern oil"), another form of some of the
 * name's words 20. The rules' own kinds add a few points
 * (`SearchRanking.kindBoost`); a table printed inside another entry loses one.
 */
export function scoreSearchMatch(facts: SearchMatchFacts, ranking: SearchRanking = {}): number {
  const { loweredQuery, tokens } = facts
  const nameText = plainMarks(facts.nameText).toLowerCase()
  // An empty reading (a query of filler alone) is no name: every name starts with "".
  const queries = (facts.rawQuery ? [facts.rawQuery, loweredQuery] : [loweredQuery]).filter(Boolean)
  // The query as typed (without its marks) is the name itself; another
  // reading of it (without filler, cut to key words) ranks just under, so
  // "On Edge" leads Edge. An empty reading is no name.
  const typed = reading(facts.rawQuery ?? loweredQuery, false)
  const readings = [...queries, reading(typed, true)].filter(Boolean)
  // Filler was dropped (not marks alone): "dark." is still the one word "dark".
  const droppedFiller =
    facts.rawQuery !== undefined &&
    reading(facts.rawQuery, false).split(' ').length !== tokens.length
  // The name without its marks ("trim wick!" as "trim wick").
  const bareName = reading(nameText, false)
  // Every word but a value ("sparks 0" for Hit Sparks), or every token when all are numbers.
  const words = tokens.filter(token => !isNumber(token))
  const named = words.length > 0 ? words : tokens
  // A query of nothing but marks squashes to nothing: it names no entity.
  const squashed = searchSquashedName(loweredQuery)
  let score = 0

  // The name as printed, or without its marks ("trim wick" for Trim Wick!).
  // Or with its punctuation as spaces ("on edge" for On-Edge).
  // Only for an ASCII name: the split drops other letters ("café" is not "caf").
  const ascii = /^[\x20-\x7e]*$/.test(nameText)
  const spacedName = ascii ? searchNameWords(nameText).join(' ') : ''
  // A root under four letters counts only as a whole name word ("try" is not in "entry").
  const nameWordList = searchNameWords(nameText)
  // The name without its filler, as a question's key words spell it.
  const fillerless = nameWordList.filter(word => !FILLER_WORDS.has(word)).join(' ')
  const inName = (part: string) =>
    part.length >= STEM_MIN_LENGTH ? nameText.includes(part) : nameWordList.includes(part)
  const isName = (q: string) =>
    q !== '' &&
    (nameText === q ||
      bareName === q ||
      spacedName === q ||
      // A hyphenated query on a spaced name ("glow-worm" for Glow Worm).
      (spacedName !== '' &&
        q
          .split(/[^a-z0-9]+/)
          .filter(Boolean)
          .join(' ') === spacedName))
  if (isName(typed) || isName(facts.rawQuery ?? loweredQuery)) score += 100
  else if (
    readings.some(isName) ||
    (facts.question === true && endsOnName(typed, nameText, tokens)) ||
    // Every typed word, filler too, in some form of the name's ("work order" for
    // Work Orders): it ranks with the cut readings, and over a shorter name one
    // of them spells ("order" for Order), as its extra words lift it.
    (droppedFiller && !facts.usedTypo && ascii && sameWordForms(typed.split(' '), nameText, false))
  ) {
    // The longer name the question ends on leads: "is it on edge?" finds On Edge before Edge.
    score += EXACT_READING_SCORE + Math.min(searchNameWords(nameText).length, 4)
  } else if (saysAlias(nameText, queries, ranking.aliases ?? NO_ALIASES)) score += 90
  else if (ascii && squashed !== '' && searchSquashedName(nameText) === squashed) score += 85
  else if (
    !facts.usedTypo &&
    ascii &&
    (sameWordForms(tokens, nameText, droppedFiller) ||
      // A question's own words kept, when they are the name's ("what is a hit spark?").
      (facts.question === true && sameWordForms(reading(typed, true).split(' '), nameText, true)) ||
      (squashed !== '' && searchWordStem(squashed) === searchSquashedName(nameText)))
  )
    score += WORD_FORM_NAME_SCORE
  else if (
    // A question's opener is no name ("will my lantern burn out?" is not Will, then words).
    // A name of filler alone ("A", "The") names nothing a query goes on from.
    nameWordList.length > 0 &&
    !nameWordList.every(word => FILLER_WORDS.has(word)) &&
    (facts.question === true ? [loweredQuery] : queries).some(
      q =>
        q.startsWith(`${nameText} `) ||
        q.startsWith(`${bareName} `) ||
        q.startsWith(`${spacedName} `) ||
        // A question's key words drop the name's filler too ("attack opportunity
        // rule" for Attack of Opportunity).
        (facts.question === true && fillerless !== '' && q.startsWith(`${fillerless} `))
    )
  ) {
    score += NAME_THEN_WORDS_SCORE
  } else if (queries.some(q => nameText.startsWith(q))) score += 50
  else if (queries.some(q => nameText.includes(q))) score += 25
  else if (
    named.length > 0 &&
    named.every(
      t =>
        nameText.includes(t) ||
        inName(searchWordStem(t)) ||
        formLands(t, bareForm(t), inName) ||
        (!/(?:ies|ied)$/.test(t) && formLands(t, searchWordForm(t), inName))
    )
  )
    score += 20
  else if (facts.usedTypo) score += typoNameScore(tokens, nameText)

  // A kind's boost lifts only the hits under the name tiers: it never beats a name.
  // A typo pays first, so nothing after lifts it over a literal tier.
  // A slip never ranks over a literal tier, whichever tier it reached.
  if (facts.usedTypo) score = Math.min(score, TYPO_NAME_SCORE) - TYPO_PENALTY
  const boost = ranking.kindBoost ?? {}
  const kind = facts.kind ?? ''
  const boosts = !facts.embedded && score < KIND_BOOST_UNDER
  // Under the name-prefix tier room for a boost is kept for every hit alike
  // when the ranking has boosts, so the rules still come first and an
  // embedded table never outruns its owner on refinements.
  const reserve = score < KIND_BOOST_UNDER && Object.keys(boost).length > 0 ? KIND_BOOST_MAX : 0
  const lift =
    boosts && facts.kind !== undefined && Object.hasOwn(boost, kind)
      ? Math.max(0, Math.min(boost[kind] ?? 0, KIND_BOOST_MAX)) || 0
      : 0
  // The refinements order hits within a tier, never across one ("Dark" with
  // the query in its description stays under "In the Dark" typed exactly),
  // and leave room for a kind's boost, so the rules still come first.
  const refined =
    (loweredQuery !== '' && plainMarks(facts.descriptionText ?? '').includes(loweredQuery)
      ? 10
      : 0) +
    Math.max(0, Number.isFinite(facts.matchedFieldCount) ? (facts.matchedFieldCount ?? 0) : 0) * 5
  const above = SCORE_TIERS.find(tier => tier > score)
  const room = above === undefined ? Number.POSITIVE_INFINITY : above - score - 1
  // A typo hit takes none (its fields matched a word it did not spell), nor an
  // embedded table, so it stays one under its owner and under the rule it names.
  const unrefined = facts.usedTypo || facts.embedded === true
  const points = unrefined ? 0 : Math.max(0, Math.min(refined, room - reserve))
  // Where a tier is too narrow for whole points, the refinements still break
  // ties, by a fraction under one point.
  const tieBreak = unrefined ? 0 : Math.min(refined, 500) / 1000
  score += Math.max(0, Math.min(points + lift, room)) + tieBreak
  // Last, so a table inside an entry always sits one under what its owner earns.
  return facts.embedded ? score - 1 : score
}
