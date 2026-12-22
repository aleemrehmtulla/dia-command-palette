// Currency conversion: "100 usd to eur", "$50 in pounds", "5k yen to dollars".
//
// Needs live exchange rates, so it only answers once the user has turned it
// on in settings and a rate table has loaded (see ../rates.js). Until then
// `looksLikeCurrency` lets the palette point at the setting instead.

import { resolve } from '../fuzzy.js';
import { formatNumber } from './index.js';

// Names and symbols people actually type. Any other ISO code ("ron", "czk")
// works too, as long as the rate table has it.
const NAMES = {
  USD: ['$', 'us$', 'dollar', 'dollars', 'us dollar', 'us dollars', 'bucks'],
  EUR: ['€', 'euro', 'euros'],
  GBP: ['£', 'pound', 'pounds', 'sterling', 'quid', 'british pound', 'british pounds'],
  JPY: ['¥', 'yen', 'japanese yen'],
  CAD: ['c$', 'ca$', 'canadian dollar', 'canadian dollars', 'canadian'],
  AUD: ['a$', 'au$', 'australian dollar', 'australian dollars', 'aussie dollars'],
  NZD: ['nz$', 'new zealand dollar', 'new zealand dollars', 'kiwi dollars'],
  CHF: ['franc', 'francs', 'swiss franc', 'swiss francs'],
  CNY: ['yuan', 'rmb', 'renminbi', 'chinese yuan'],
  INR: ['₹', 'rupee', 'rupees', 'indian rupee', 'indian rupees'],
  SGD: ['s$', 'singapore dollar', 'singapore dollars'],
  HKD: ['hk$', 'hong kong dollar', 'hong kong dollars'],
  KRW: ['₩', 'won', 'korean won'],
  MXN: ['peso', 'pesos', 'mexican peso', 'mexican pesos'],
  BRL: ['r$', 'real', 'reais', 'brazilian real'],
  SEK: ['swedish krona', 'swedish kronor'],
  NOK: ['norwegian krone', 'norwegian kroner'],
  DKK: ['danish krone', 'danish kroner'],
  PLN: ['zloty', 'zlotys'],
  TRY: ['lira', 'turkish lira'],
  ILS: ['₪', 'shekel', 'shekels'],
  AED: ['dirham', 'dirhams'],
  SAR: ['riyal', 'riyals'],
  ZAR: ['rand'],
  THB: ['฿', 'baht'],
  PHP: ['₱', 'philippine peso', 'philippine pesos'],
  IDR: ['rupiah'],
  MYR: ['ringgit'],
  VND: ['₫', 'dong'],
  PKR: ['pakistani rupee', 'pakistani rupees'],
  EGP: ['egyptian pound', 'egyptian pounds'],
  NGN: ['₦', 'naira'],
  KES: ['kenyan shilling', 'kenyan shillings'],
};

const KNOWN = new Map();
for (const [code, names] of Object.entries(NAMES)) {
  KNOWN.set(code.toLowerCase(), code);
  for (const name of names) KNOWN.set(name, code);
}

const MULTIPLIERS = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

// [symbol] [amount] [k|million] <currency> to|in <currency>
const PATTERN =
  /^([$€£¥₹₩₪₱₫₦฿])?\s*(\d[\d,]*\.?\d*|\.\d+)?\s*(?:(thousand|million|billion|mil|bn|k|m|b)\b)?\s*(.*?)\s+(?:to|in|into|as|=|->|→)\s+(.+?)\??$/i;

/** @param rates the table from loadRates(), or null if off or unavailable */
export function convertCurrency(query, { rates } = {}) {
  if (!rates) return null;
  const parsed = parse(query, (code) => code in rates.values);
  if (!parsed) return null;

  const { amount, from, to } = parsed;
  const rate = rates.values[to] / rates.values[from];
  const text = money(amount * rate);
  return {
    title: `${formatNumber(amount)} ${from} = ${text} ${to}`,
    detail: `1 ${from} = ${money(rate)} ${to} · rates from ${day(rates.updated)}`,
    value: text,
    icon: 'equals',
  };
}

/** True if the query reads as a currency conversion, rates or no rates. */
export function looksLikeCurrency(query) {
  return parse(query, () => false) !== null;
}

function parse(query, isListed) {
  const match = query.trim().match(PATTERN);
  if (!match) return null;
  const [, symbol, digits, multiplier, fromText, toText] = match;

  // "$50 to eur" names its currency with the symbol; "50 usd to eur" with a word.
  if (symbol && fromText) return null;
  const from = currency(symbol ?? fromText, isListed);
  const to = currency(toText, isListed);
  if (!from || !to || from === to) return null;

  const amount = Number((digits ?? '1').replace(/,/g, '')) * (MULTIPLIERS[multiplier?.toLowerCase()] ?? 1);
  return Number.isFinite(amount) ? { amount, from, to } : null;
}

function currency(text, isListed) {
  const name = text.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
  if (/^[a-z]{3}$/.test(name) && isListed(name.toUpperCase())) return name.toUpperCase();
  // Misspellings are forgiven: "dollers", "ruppees".
  return resolve(KNOWN, name) ?? null;
}

// Two decimals for everyday amounts, more for very small ones (1 JPY in USD).
function money(value) {
  if (Math.abs(value) >= 1) return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return formatNumber(value, 4);
}

function day(timestamp) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(timestamp);
}
