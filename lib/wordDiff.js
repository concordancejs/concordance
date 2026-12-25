'use strict'

const fastDiff = require('fast-diff')

const EQUAL = fastDiff.EQUAL
const DELETE = fastDiff.DELETE
const INSERT = fastDiff.INSERT

// Words longer than this (in code points) are refined at the character level
// instead of being highlighted as a single changed word.
const MAX_WORD_LENGTH = 30

// Upper bound on the number of LCS cells computed for the token diff. Lines
// with more tokens than this fall back to a character-level diff.
const MAX_LCS_CELLS = 1e6

const WORD = /[\p{L}\p{N}_]/u
const SPACE = /\s/u

const KIND_WORD = 'word'
const KIND_SPACE = 'space'
const KIND_OTHER = 'other'

function classify (char) {
  if (WORD.test(char)) return KIND_WORD
  if (SPACE.test(char)) return KIND_SPACE
  return KIND_OTHER
}

function codePointLength (string) {
  let length = 0
  for (const _ of string) { // eslint-disable-line no-unused-vars
    length++
  }
  return length
}

// Splits a string into runs of word characters, whitespace and everything
// else. Iterating code points keeps surrogate pairs (and thus emoji) intact.
function tokenize (string) {
  const tokens = []
  let value = ''
  let kind = null
  for (const char of string) {
    const nextKind = classify(char)
    if (value !== '' && nextKind !== kind) {
      tokens.push({ kind, value })
      value = ''
    }
    kind = nextKind
    value += char
  }
  if (value !== '') tokens.push({ kind, value })
  return tokens
}

function push (operations, code, value) {
  if (value === '') return
  const last = operations[operations.length - 1]
  if (last !== undefined && last[0] === code) {
    last[1] += value
  } else {
    operations.push([code, value])
  }
}

// Longest-common-subsequence diff over token values, returned as fast-diff
// style [code, string] tuples.
function diffTokens (actualTokens, expectedTokens) {
  const actual = actualTokens.map(token => token.value)
  const expected = expectedTokens.map(token => token.value)
  const actualLength = actual.length
  const expectedLength = expected.length

  // The table stores the length of the LCS of the remaining suffixes.
  const width = expectedLength + 1
  const table = new Uint32Array((actualLength + 1) * width)
  for (let i = actualLength - 1; i >= 0; i--) {
    for (let j = expectedLength - 1; j >= 0; j--) {
      table[(i * width) + j] = actual[i] === expected[j]
        ? table[((i + 1) * width) + j + 1] + 1
        : Math.max(table[((i + 1) * width) + j], table[(i * width) + j + 1])
    }
  }

  // Walk the table, emitting deletions before insertions so that a changed
  // word reads as "delete then insert".
  const operations = []
  const deletions = []
  const insertions = []
  const flushDeletions = () => {
    for (const value of deletions) push(operations, DELETE, value)
    deletions.length = 0
    for (const value of insertions) push(operations, INSERT, value)
    insertions.length = 0
  }

  let i = 0
  let j = 0
  while (i < actualLength && j < expectedLength) {
    if (actual[i] === expected[j]) {
      flushDeletions()
      push(operations, EQUAL, actual[i])
      i++
      j++
    } else if (table[((i + 1) * width) + j] >= table[(i * width) + j + 1]) {
      deletions.push(actual[i])
      i++
    } else {
      insertions.push(expected[j])
      j++
    }
  }
  while (i < actualLength) deletions.push(actual[i++])
  while (j < expectedLength) insertions.push(expected[j++])
  flushDeletions()

  return operations
}

// Replaces one-for-one changes between two long words with a character-level
// diff, so long identifiers keep showing the exact characters that changed.
function refineLongWords (operations) {
  const refined = []
  for (let index = 0; index < operations.length; index++) {
    const operation = operations[index]
    const next = operations[index + 1]
    if (
      operation[0] === DELETE && next !== undefined && next[0] === INSERT &&
      isLongWord(operation[1]) && isLongWord(next[1])
    ) {
      for (const part of fastDiff(operation[1], next[1])) push(refined, part[0], part[1])
      index++
      continue
    }
    push(refined, operation[0], operation[1])
  }
  return refined
}

function isLongWord (string) {
  return isSingleWord(string) && codePointLength(string) > MAX_WORD_LENGTH
}

function isSingleWord (string) {
  const tokens = tokenize(string)
  return tokens.length === 1 && tokens[0].kind === KIND_WORD
}

// Diffs two single-line strings word by word. Whole words are kept intact
// unless they are very long, in which case characters are diffed instead.
module.exports = function wordDiff (actual, expected) {
  if (actual === expected) return actual === '' ? [] : [[EQUAL, actual]]

  const actualTokens = tokenize(actual)
  const expectedTokens = tokenize(expected)
  if (actualTokens.length * expectedTokens.length > MAX_LCS_CELLS) {
    return fastDiff(actual, expected)
  }

  const operations = diffTokens(actualTokens, expectedTokens)
  return refineLongWords(operations)
}

module.exports.MAX_WORD_LENGTH = MAX_WORD_LENGTH
