process.env.TZ = 'America/Toronto';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NOW } from './helpers.mjs';

const { calculate } = await import('../extension/palette/answers/calc.js');
const { convertUnits } = await import('../extension/palette/answers/units.js');
const { convertTime, worldTime } = await import('../extension/palette/answers/time.js');
const { convertCurrency, looksLikeCurrency } = await import('../extension/palette/answers/currency.js');
const { instantAnswer } = await import('../extension/palette/answers/index.js');

const now = new Date(NOW);
const rates = { values: { USD: 1, EUR: 0.934, GBP: 0.782, JPY: 161.6, INR: 92.4, RON: 4.99 }, updated: NOW };

test('calculator: arithmetic, precedence, percentages', () => {
  const value = (query) => calculate(query)?.value;
  assert.equal(value('1 + 1'), '2');
  assert.equal(value('2 * (3 + 4)'), '14');
  assert.equal(value('0.1 + 0.2'), '0.3');
  assert.equal(value('2^10'), '1,024');
  assert.equal(value('50% * 80'), '40');
  assert.equal(value('20% of 150'), '30');
  assert.equal(value('1,000 * 3'), '3,000');
  assert.equal(value('6 × 7'), '42');
  assert.equal(value('-2^2'), '-4');
  assert.equal(value('(-2)^2'), '4');
  assert.equal(value('2^-1'), '0.5');
  assert.equal(value('2^3^2'), '512');
  assert.equal(value('10 % 3'), '1');
  assert.equal(value('10 % (2 + 1)'), '1');
  assert.equal(value('50% + 1'), '1.5');
  assert.equal(value('50%'), '0.5');
  assert.equal(value('100 - 10%'), '90');
  assert.equal(value('(200 + 15%) * 2'), '460');
  assert.equal(value('100 - 10% * 2'), '99.8');
  assert.equal(value('0 x 10'), '0');
});

test('calculator leaves non-arithmetic alone', () => {
  for (const query of ['7', 'hello', '2026-12-21', '555-123-4567', '1/0', '2 +', '(3', '0x10', '2 + 0xff', '5 % 0']) {
    assert.equal(calculate(query), null, query);
  }
});

test('units: temperature, length, weight, volume, speed', () => {
  const title = (query) => convertUnits(query)?.title;
  assert.equal(title('30°F to Celsius'), '30 °F = -1.11 °C');
  assert.equal(title('98.6 f to c'), '98.6 °F = 37 °C');
  assert.equal(title('10 km in miles'), '10 km = 6.21371 mi');
  assert.equal(title('150 lbs to kg'), '150 lb = 68.0389 kg');
  assert.equal(title('2 cups to ml'), '2 cups = 473.176 ml');
  assert.match(title('60 mph to km/h'), /= 96\.56/);
});

test('units: typos are forgiven, mismatches are not', () => {
  assert.equal(convertUnits('30 farenheit to celcius')?.title, '30 °F = -1.11 °C');
  assert.equal(convertUnits('10 kilometrs to miles')?.title, '10 km = 6.21371 mi');
  assert.equal(convertUnits('10 km to kg'), null);
  assert.equal(convertUnits('10 km'), null);
});

test('world time: places, countries, abbreviations, typos', () => {
  assert.equal(worldTime('singapore time', now)?.title, '1:00 AM in Singapore');
  assert.equal(worldTime('time in tokyo', now)?.title, '2:00 AM in Tokyo');
  assert.equal(worldTime('what time is it in london?', now)?.title, '5:00 PM in London');
  assert.equal(worldTime('india time', now)?.title, '10:30 PM in India');
  assert.equal(worldTime('egypt time', now)?.title, '7:00 PM in Egypt');
  assert.equal(worldTime('pst time', now)?.title, '9:00 AM in PST');
  assert.equal(worldTime('time in tokio', now)?.title, '2:00 AM in Tokyo');
  assert.match(worldTime('singapore time', now).detail, /GMT\+8 · 13 hours ahead/);
});

test('world time ignores ordinary phrases', () => {
  for (const query of ['time management', 'part time jobs', 'lunch time', 'time', 'time in narnia']) {
    assert.equal(worldTime(query, now), null, query);
  }
});

test('time conversion between places, to and from here', () => {
  const answer = (query) => convertTime(query, now);
  assert.equal(answer('5pm london in tokyo').title, '2:00 AM in Tokyo');
  assert.equal(answer('5pm london in tokyo').detail, '5:00 PM in London · the next day');
  assert.equal(answer('5 pm London and Tokyo').title, '2:00 AM in Tokyo');
  assert.equal(answer('17:00 london in new york').title, '12:00 PM in New York');
  assert.equal(answer('5pm in tokyo').title, '7:00 AM in Tokyo');
  assert.equal(answer('5pm tokyo').title, '3:00 AM your time');
  assert.equal(answer('noon sydney in london').title, '1:00 AM in London');
  assert.equal(answer('5pm lodnon in tokio').title, '2:00 AM in Tokyo');
});

test('time conversion with no time stated uses the time it is now', () => {
  const answer = (query) => convertTime(query, now);
  const there = answer('toronto time to cape town time');
  assert.match(there.title, /^\d{1,2}:\d{2} [AP]M in Cape Town$/);
  assert.match(there.detail, /^\d{1,2}:\d{2} [AP]M in Toronto · (the next day · )?[67] hours ahead$/);
  assert.match(answer('Cape Town time in Toronto').detail, /[67] hours behind$/);
  assert.equal(answer('london time vs new york').title.endsWith('in New York'), true);
  assert.match(answer('london time to lisbon time').detail, /in London · same time$/);

  for (const query of ['toronto to cape town', 'part time to full time', 'time to market', 'toronto time to narnia time', 'toronto time to toronto time']) {
    assert.equal(answer(query), null, query);
  }
});

test('time conversion needs an unmistakable time and known places', () => {
  for (const query of ['5 london in tokyo', '5pm narnia in tokyo', '5pm', '5pm meeting', '25:00 london in tokyo']) {
    assert.equal(convertTime(query, now), null, query);
  }
});

test('currency: codes, symbols, shorthand, typos', () => {
  const title = (query) => convertCurrency(query, { rates })?.title;
  assert.equal(title('100 usd to eur'), '100 USD = 93.40 EUR');
  assert.equal(title('$50 in pounds'), '50 USD = 39.10 GBP');
  assert.equal(title('5k yen to dollars'), '5,000 JPY = 30.94 USD');
  assert.equal(title('2 million inr to usd'), '2,000,000 INR = 21,645.02 USD');
  assert.equal(title('usd to eur'), '1 USD = 0.93 EUR'.replace('0.93', '0.934'));
  assert.equal(title('100 dollers to euros'), '100 USD = 93.40 EUR');
  assert.equal(title('100 ron to usd'), '100 RON = 20.04 USD');
});

test('currency stays silent without rates, and for non-currency', () => {
  assert.equal(convertCurrency('100 usd to eur', { rates: null }), null);
  assert.equal(convertCurrency('100 usd to usd', { rates }), null);
  assert.equal(convertCurrency('100 usd to xyz', { rates }), null);
  assert.ok(looksLikeCurrency('100 usd to eur'));
  assert.ok(!looksLikeCurrency('how to cook'));
  assert.ok(!looksLikeCurrency('react to vue'));
});

test('instantAnswer picks the right answerer where phrasings overlap', () => {
  assert.equal(instantAnswer('150 pounds to kg', { rates }).title, '150 lb = 68.0389 kg');
  assert.equal(instantAnswer('100 pounds to dollars', { rates }).title, '100 GBP = 127.88 USD');
  assert.equal(instantAnswer('weather', { rates }), null);
});
