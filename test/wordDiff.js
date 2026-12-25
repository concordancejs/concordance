const test = require('ava')
const fastDiff = require('fast-diff')

const wordDiff = require('../lib/wordDiff')

const { EQUAL, DELETE, INSERT } = fastDiff

// Renders diff tuples as a compact string so failures are easy to read.
// e.g. [[EQUAL, 'the '], [DELETE, 'cat'], [INSERT, 'car']] => '=the | -cat | +car'
const render = operations => operations
  .map(([code, string]) => `${code === EQUAL ? '=' : code === DELETE ? '-' : '+'}${string}`)
  .join(' | ')

const assertDiff = (t, actual, expected, expectedOperations) => {
  const operations = wordDiff(actual, expected)
  t.is(render(operations), render(expectedOperations))
}

test('keeps a short changed word whole instead of diffing its characters', t => {
  assertDiff(t, 'the cat sleeps', 'the car sleeps', [
    [EQUAL, 'the '],
    [DELETE, 'cat'],
    [INSERT, 'car'],
    [EQUAL, ' sleeps'],
  ])
})

test('highlights a replacement of a whole single-word line', t => {
  assertDiff(t, 'bar', 'baz', [
    [DELETE, 'bar'],
    [INSERT, 'baz'],
  ])
})

test('keeps the unchanged spacing between words', t => {
  assertDiff(t, 'const totalCount = items.length', 'const totalCount = items.size', [
    [EQUAL, 'const totalCount = items.'],
    [DELETE, 'length'],
    [INSERT, 'size'],
  ])
})

test('inserts and deletes whole words', t => {
  assertDiff(t, 'hello world', 'hello brave world', [
    [EQUAL, 'hello '],
    [INSERT, 'brave '],
    [EQUAL, 'world'],
  ])

  assertDiff(t, 'one two three', 'one three', [
    [EQUAL, 'one '],
    [DELETE, 'two '],
    [EQUAL, 'three'],
  ])
})

test('diffs punctuation separately from the surrounding words', t => {
  assertDiff(t, 'foo, bar', 'foo. bar', [
    [EQUAL, 'foo'],
    [DELETE, ','],
    [INSERT, '.'],
    [EQUAL, ' bar'],
  ])
})

test('refines changed words longer than 30 characters at the character level', t => {
  const prefix = 'a'.repeat(20)
  const suffix = 'z'.repeat(20)
  assertDiff(t, `${prefix}AAAAA${suffix}`, `${prefix}BBBBB${suffix}`, [
    [EQUAL, prefix],
    [DELETE, 'AAAAA'],
    [INSERT, 'BBBBB'],
    [EQUAL, suffix],
  ])
})

test('keeps a changed word of exactly 30 characters whole', t => {
  const actual = `${'a'.repeat(29)}x`
  const expected = `${'a'.repeat(29)}y`
  assertDiff(t, actual, expected, [
    [DELETE, actual],
    [INSERT, expected],
  ])
})

test('keeps non-Latin short words whole', t => {
  assertDiff(t, '안녕하세요 세계', '안녕하세요 세상', [
    [EQUAL, '안녕하세요 '],
    [DELETE, '세계'],
    [INSERT, '세상'],
  ])
})

test('refines long non-Latin words at the character level', t => {
  const prefix = '한'.repeat(31)
  assertDiff(t, `${prefix}글`, `${prefix}문`, [
    [EQUAL, prefix],
    [DELETE, '글'],
    [INSERT, '문'],
  ])
})

test('does not split surrogate pairs', t => {
  assertDiff(t, 'a😀b', 'a😀c', [
    [EQUAL, 'a😀'],
    [DELETE, 'b'],
    [INSERT, 'c'],
  ])
})

test('handles empty strings', t => {
  t.deepEqual(wordDiff('', ''), [])
  assertDiff(t, '', 'abc', [[INSERT, 'abc']])
  assertDiff(t, 'abc', '', [[DELETE, 'abc']])
})

test('keeps identical strings intact', t => {
  t.deepEqual(wordDiff('the cat sleeps', 'the cat sleeps'), [[EQUAL, 'the cat sleeps']])
})
