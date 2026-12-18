'use strict'

const { diffArrays } = require('diff')
const fastDiff = require('fast-diff')

const longIdentifier = /^\w{31,}$/

function tokenize (string) {
  const tokens = string.match(/\w+|[^\w]/gu) || []
  return tokens.reduce((result, token) => {
    if (longIdentifier.test(token)) {
      for (const character of token) result.push(character)
    } else {
      result.push(token)
    }
    return result
  }, [])
}

// Keep short words atomic, but retain precise edits in long identifiers.
module.exports = (actual, expected) => {
  // Neither side has word boundaries to preserve. Avoid large character arrays.
  if (longIdentifier.test(actual) && longIdentifier.test(expected)) {
    return fastDiff(actual, expected)
  }

  return diffArrays(tokenize(actual), tokenize(expected)).map(change => [
    change.added ? fastDiff.INSERT : change.removed ? fastDiff.DELETE : fastDiff.EQUAL,
    change.value.join(''),
  ])
}
