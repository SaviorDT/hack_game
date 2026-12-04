export type CompletionTrigger = 'auto' | 'tab'

export type CommandCompletionProvider = (
  rawText: string,
  cursorIndex: number,
) => readonly string[]

export interface EditResult {
  readonly value: string
  readonly cursorIndex: number
}

function scanWordBoundary(
  characters: readonly string[],
  startIndex: number,
  step: -1 | 1,
): number {
  let index = startIndex
  const inBounds = (pos: number) => (step < 0 ? pos > 0 : pos < characters.length)
  const charAt = (pos: number) => characters[step < 0 ? pos - 1 : pos]

  while (inBounds(index) && /\s/.test(charAt(index))) {
    index += step
  }
  while (inBounds(index) && !/\s/.test(charAt(index))) {
    index += step
  }
  return index
}

/** Deletes the previous word and any immediately preceding whitespace before `cursorIndex`. */
export function deleteWordBeforeCursor(value: string, cursorIndex: number): EditResult {
  const characters = Array.from(value)
  const start = Math.max(0, Math.min(cursorIndex, characters.length))
  const deleteStart = scanWordBoundary(characters, start, -1)
  characters.splice(deleteStart, start - deleteStart)
  return { value: characters.join(''), cursorIndex: deleteStart }
}

/** Deletes the next word and any immediately following whitespace after `cursorIndex`. */
export function deleteWordAfterCursor(value: string, cursorIndex: number): EditResult {
  const characters = Array.from(value)
  const start = Math.max(0, Math.min(cursorIndex, characters.length))
  const deleteEnd = scanWordBoundary(characters, start, 1)
  characters.splice(start, deleteEnd - start)
  return { value: characters.join(''), cursorIndex: start }
}

/** Returns word-end cursor indices in `value`, excluding a leading `acc` command word. */
export function getWordEndStops(value: string): number[] {
  const characters = Array.from(value)
  const stops: number[] = []
  let index = 0
  let isFirstWord = true

  while (index < characters.length) {
    while (index < characters.length && /\s/.test(characters[index])) {
      index += 1
    }
    if (index >= characters.length) {
      break
    }
    const wordStart = index
    while (index < characters.length && !/\s/.test(characters[index])) {
      index += 1
    }
    const word = characters.slice(wordStart, index).join('')
    if (!(isFirstWord && word.toLowerCase() === 'acc')) {
      stops.push(index)
    }
    isFirstWord = false
  }

  return stops
}

/** Moves `cursorIndex` left or right to the adjacent non-`acc` word end, or stays put if none exists. */
export function moveCursorByWordEnd(
  value: string,
  cursorIndex: number,
  direction: -1 | 1,
): number {
  const stops = getWordEndStops(value)
  if (direction < 0) {
    for (let index = stops.length - 1; index >= 0; index -= 1) {
      if (stops[index] < cursorIndex) {
        return stops[index]
      }
    }
    return cursorIndex
  }

  for (const stop of stops) {
    if (stop > cursorIndex) {
      return stop
    }
  }
  return cursorIndex
}

function findPrefixMatches(candidates: readonly string[], prefix: string): string[] {
  const lowerPrefix = prefix.toLowerCase()
  return [...new Set(candidates.filter((candidate) => candidate.toLowerCase().startsWith(lowerPrefix)))]
}

function getCommonPrefix(values: readonly string[]): string {
  let prefix = values[0] ?? ''
  for (const value of values.slice(1)) {
    let index = 0
    while (
      index < prefix.length &&
      index < value.length &&
      prefix[index].toLowerCase() === value[index].toLowerCase()
    ) {
      index += 1
    }
    prefix = prefix.slice(0, index)
  }
  return prefix
}

function resolveSingleToken(matches: readonly string[], prefix: string): string | null {
  if (matches.length === 0) {
    return null
  }
  if (matches.length === 1) {
    return matches[0]
  }
  const commonPrefix = getCommonPrefix(matches)
  return commonPrefix.length > prefix.length ? commonPrefix : null
}

function replaceTokenRange(
  characters: readonly string[],
  tokenStart: number,
  tokenEnd: number,
  replacement: string,
): EditResult {
  const nextChars = [...characters]
  const replacementChars = Array.from(replacement)
  nextChars.splice(tokenStart, tokenEnd - tokenStart, ...replacementChars)
  return {
    value: nextChars.join(''),
    cursorIndex: tokenStart + replacementChars.length,
  }
}

function splitAndCompleteToken(
  characters: readonly string[],
  tokenStart: number,
  tokenEnd: number,
  prefix: string,
  candidates: readonly string[],
  getCandidates: CommandCompletionProvider,
): EditResult | null {
  const prefixChars = Array.from(prefix)
  const beforeToken = characters.slice(0, tokenStart).join('')
  const afterToken = characters.slice(tokenEnd).join('')

  for (let splitIndex = prefixChars.length - 1; splitIndex >= 1; splitIndex -= 1) {
    const head = prefixChars.slice(0, splitIndex).join('')
    const headCandidate = candidates.find((candidate) => candidate.toLowerCase() === head.toLowerCase())
    if (!headCandidate) {
      continue
    }
    const tail = prefixChars.slice(splitIndex).join('')
    const splitValue = `${beforeToken}${headCandidate} ${tail}${afterToken}`
    const splitCursorIndex = tokenStart + Array.from(headCandidate).length + 1 + Array.from(tail).length
    const nextCandidates = getCandidates(splitValue, splitCursorIndex)
    const tailMatches = findPrefixMatches(nextCandidates, tail)
    if (tailMatches.length === 0) {
      continue
    }
    const completedTail = resolveSingleToken(tailMatches, tail) ?? tail
    return replaceTokenRange(characters, tokenStart, tokenEnd, `${headCandidate} ${completedTail}`)
  }

  return null
}

/**
 * Attempts to complete the token at `cursorIndex`. When no candidate matches the whole token,
 * splits off a completed candidate prefix and inserts a space before completing the suffix.
 */
export function completeCommandAtCursor(
  value: string,
  cursorIndex: number,
  getCandidates: CommandCompletionProvider,
  trigger: CompletionTrigger,
): EditResult | null {
  const characters = Array.from(value)
  const clampedCursor = Math.max(0, Math.min(cursorIndex, characters.length))

  let tokenStart = clampedCursor
  while (tokenStart > 0 && !/\s/.test(characters[tokenStart - 1])) {
    tokenStart -= 1
  }
  let tokenEnd = clampedCursor
  while (tokenEnd < characters.length && !/\s/.test(characters[tokenEnd])) {
    tokenEnd += 1
  }

  if (trigger === 'auto' && tokenEnd > clampedCursor) {
    return null
  }

  const prefix = characters.slice(tokenStart, clampedCursor).join('')
  if (trigger === 'auto' && prefix.length === 0) {
    return null
  }

  const candidates = getCandidates(value, clampedCursor)
  const matches = findPrefixMatches(candidates, prefix)
  if (matches.length > 0) {
    const completed = resolveSingleToken(matches, prefix)
    if (!completed || (completed === prefix && tokenEnd === clampedCursor)) {
      return null
    }
    return replaceTokenRange(characters, tokenStart, tokenEnd, completed)
  }

  return splitAndCompleteToken(characters, tokenStart, tokenEnd, prefix, candidates, getCandidates)
}

export interface CompletionAnimationPlan {
  readonly initial: EditResult
  readonly target: EditResult
  readonly totalSteps: number
  stepAt(step: number): EditResult
}

function commonPrefixLength(a: readonly string[], b: readonly string[]): number {
  const limit = Math.min(a.length, b.length)
  let index = 0
  while (index < limit && a[index].toLowerCase() === b[index].toLowerCase()) {
    index += 1
  }
  return index
}

/**
 * Splits a completion result into an immediate starting state (preserving typed text and any
 * inserted boundary space) and per-character typing steps up to `target`.
 */
export function planCompletionAnimation(
  currentValue: string,
  currentCursor: number,
  targetValue: string,
  targetCursor: number,
): CompletionAnimationPlan {
  const currentLeft = Array.from(currentValue).slice(0, currentCursor)
  const targetChars = Array.from(targetValue)
  const targetLeft = targetChars.slice(0, targetCursor)
  const afterCursor = targetChars.slice(targetCursor).join('')

  const common = commonPrefixLength(currentLeft, targetLeft)
  const rawInitialLength =
    common === currentLeft.length ? currentLeft.length : currentLeft.length + 1
  const initialLength = Math.min(targetLeft.length, rawInitialLength)
  const totalSteps = Math.max(0, targetLeft.length - initialLength)

  const stateAt = (leftLength: number): EditResult => ({
    value: `${targetLeft.slice(0, leftLength).join('')}${afterCursor}`,
    cursorIndex: leftLength,
  })

  return {
    initial: stateAt(initialLength),
    target: { value: targetValue, cursorIndex: targetCursor },
    totalSteps,
    stepAt: (step: number) => stateAt(Math.min(targetLeft.length, initialLength + step)),
  }
}
