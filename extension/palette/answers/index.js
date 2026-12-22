// Instant answers: things the palette can work out itself instead of sending
// you to a search engine. Each answerer takes the query and returns
// { title, value, icon } or null; the first one that understands it wins.
//
//   "2 * (3 + 4)"        → 14
//   "30°F to celsius"    → -1.11 °C
//   "singapore time"     → 9:41 PM in Singapore
//   "5pm london in tokyo" → 2:00 AM in Tokyo
//   "100 usd to eur"     → 93.40 EUR   (opt-in; needs exchange rates)
//
// Everything is computed locally. Currency is the one answer that needs live
// data, so it stays silent until the user turns it on and rates have loaded.

import { calculate } from './calc.js';
import { convertCurrency } from './currency.js';
import { convertTime, worldTime } from './time.js';
import { convertUnits } from './units.js';

// Order matters where phrasings overlap: "150 pounds to kg" is a weight
// before "100 pounds to dollars" is money.
const ANSWERERS = [
  (query) => calculate(query),
  (query) => convertUnits(query),
  convertCurrency,
  (query) => convertTime(query),
  (query) => worldTime(query),
];

/** @returns {{ title: string, value: string, detail?: string, icon: string } | null} */
export function instantAnswer(query, context = {}) {
  for (const answer of ANSWERERS) {
    try {
      const result = answer(query, context);
      if (result) return result;
    } catch {
      // An answerer that trips over odd input just doesn't answer.
    }
  }
  return null;
}

/** Trims floating-point noise and groups thousands: 0.30000000000000004 → "0.3". */
export function formatNumber(value, significant = 12) {
  const rounded = Number(value.toPrecision(significant));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 });
}
