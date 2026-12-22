import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.mjs';

const { addressKey, isTypoScore, prettyUrl, score, toUrl } = await import('../extension/palette/match.js');
const { isTypoOf, resolve } = await import('../extension/palette/fuzzy.js');

test('prettyUrl drops the scheme, www and a trailing slash', () => {
  assert.equal(prettyUrl('https://www.github.com/'), 'github.com');
  assert.equal(prettyUrl('https://react.dev/reference/react'), 'react.dev/reference/react');
});

test('addressKey treats scheme, www, case and trailing slash as the same place', () => {
  assert.equal(addressKey('https://www.Acme.dev/'), addressKey('http://acme.dev'));
  assert.notEqual(addressKey('https://acme.dev/a'), addressKey('https://acme.dev/b'));
});

test('toUrl recognises addresses and leaves words alone', () => {
  assert.equal(toUrl('acme.dev'), 'https://acme.dev');
  assert.equal(toUrl('localhost:3000'), 'http://localhost:3000');
  assert.equal(toUrl('chrome://flags'), 'chrome://flags');
  assert.equal(toUrl('claude'), null);
  assert.equal(toUrl('how to cook'), null);
});

test('score ranks a title prefix above a word start above a fragment', () => {
  const prefix = score('Hacker News', 'https://news.ycombinator.com/', 'hack');
  const wordStart = score('The Hacker', 'https://example.com/', 'hack');
  const inside = score('Lifehacks', 'https://example.com/', 'hack');
  assert.ok(prefix > wordStart && wordStart > inside && inside > 0);
  assert.equal(score('Hacker News', 'https://news.ycombinator.com/', 'zebra'), 0);
});

test('score forgives a typo, below every exact match', () => {
  const typo = score('Hacker News', 'https://news.ycombinator.com/', 'hacekr');
  assert.ok(typo > 0 && isTypoScore(typo));
  assert.ok(typo < score('Lifehacks hacker', 'https://example.com/', 'hacker'));
  assert.ok(score('Pull requests', 'https://github.com/pulls', 'pull reqeusts') > 0);
});

test('typos need five letters and the right first letter', () => {
  assert.ok(isTypoOf('gihtub', 'github'));
  assert.ok(isTypoOf('calne', 'calendar')); // still typing
  assert.ok(!isTypoOf('gti', 'git'));
  assert.ok(!isTypoOf('hithub', 'github'));
  assert.ok(!isTypoOf('pallete', 'palette')); // two slips in seven letters
});

test('resolve finds the closest known name and declines a tie', () => {
  const units = new Map([['fahrenheit', 'F'], ['celsius', 'C'], ['metre', 'm'], ['metro', 'x']]);
  assert.equal(resolve(units, 'farenheit'), 'F');
  assert.equal(resolve(units, 'celcius'), 'C');
  assert.equal(resolve(units, 'metra'), undefined);
  assert.equal(resolve(units, 'zzzzz'), undefined);
});
