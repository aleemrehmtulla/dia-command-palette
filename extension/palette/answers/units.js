// Unit conversion: "30°F to celsius", "10 km in miles", "2 cups to ml".
//
// Each unit is [symbol shown in the answer, factor to the category's base
// unit, ...names it's recognised by]. Volumes are US customary.

import { resolve } from '../fuzzy.js';
import { formatNumber } from './index.js';

const CATEGORIES = {
  length: [
    ['mm', 0.001, 'mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres'],
    ['cm', 0.01, 'cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres'],
    ['m', 1, 'm', 'meter', 'meters', 'metre', 'metres'],
    ['km', 1000, 'km', 'kilometer', 'kilometers', 'kilometre', 'kilometres'],
    ['in', 0.0254, 'in', 'inch', 'inches', '"'],
    ['ft', 0.3048, 'ft', 'foot', 'feet', "'"],
    ['yd', 0.9144, 'yd', 'yard', 'yards'],
    ['mi', 1609.344, 'mi', 'mile', 'miles'],
  ],
  mass: [
    ['mg', 1e-6, 'mg', 'milligram', 'milligrams'],
    ['g', 0.001, 'g', 'gram', 'grams'],
    ['kg', 1, 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms'],
    ['oz', 0.028349523125, 'oz', 'ounce', 'ounces'],
    ['lb', 0.45359237, 'lb', 'lbs', 'pound', 'pounds'],
    ['st', 6.35029318, 'st', 'stone', 'stones'],
    ['t', 1000, 't', 'tonne', 'tonnes', 'metric ton', 'metric tons'],
  ],
  volume: [
    ['ml', 0.001, 'ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres'],
    ['L', 1, 'l', 'liter', 'liters', 'litre', 'litres'],
    ['tsp', 0.00492892159375, 'tsp', 'teaspoon', 'teaspoons'],
    ['tbsp', 0.01478676478125, 'tbsp', 'tablespoon', 'tablespoons'],
    ['fl oz', 0.0295735295625, 'fl oz', 'floz', 'fluid ounce', 'fluid ounces'],
    ['cups', 0.2365882365, 'cup', 'cups'],
    ['pt', 0.473176473, 'pt', 'pint', 'pints'],
    ['qt', 0.946352946, 'qt', 'quart', 'quarts'],
    ['gal', 3.785411784, 'gal', 'gallon', 'gallons'],
  ],
  speed: [
    ['m/s', 1, 'm/s', 'mps', 'meters per second', 'metres per second'],
    ['km/h', 1 / 3.6, 'km/h', 'kmh', 'kph', 'kilometers per hour', 'kilometres per hour'],
    ['mph', 0.44704, 'mph', 'miles per hour'],
    ['kn', 0.514444, 'kn', 'knot', 'knots'],
  ],
  area: [
    ['m²', 1, 'm2', 'm²', 'sqm', 'sq m', 'square meter', 'square meters', 'square metre', 'square metres'],
    ['km²', 1e6, 'km2', 'km²', 'sq km', 'square kilometer', 'square kilometers', 'square kilometres'],
    ['ft²', 0.09290304, 'ft2', 'ft²', 'sqft', 'sq ft', 'square foot', 'square feet'],
    ['mi²', 2589988.110336, 'mi2', 'mi²', 'sq mi', 'square mile', 'square miles'],
    ['acres', 4046.8564224, 'acre', 'acres'],
    ['ha', 10000, 'ha', 'hectare', 'hectares'],
  ],
  duration: [
    ['ms', 0.001, 'ms', 'millisecond', 'milliseconds'],
    ['s', 1, 's', 'sec', 'secs', 'second', 'seconds'],
    ['min', 60, 'min', 'mins', 'minute', 'minutes'],
    ['h', 3600, 'h', 'hr', 'hrs', 'hour', 'hours'],
    ['days', 86400, 'd', 'day', 'days'],
    ['weeks', 604800, 'wk', 'week', 'weeks'],
  ],
};

// Temperature isn't a simple factor, so it converts through Celsius.
const TEMPERATURE = {
  c: { symbol: '°C', names: ['c', 'celsius', 'centigrade'], toC: (v) => v, fromC: (v) => v },
  f: { symbol: '°F', names: ['f', 'fahrenheit'], toC: (v) => ((v - 32) * 5) / 9, fromC: (v) => (v * 9) / 5 + 32 },
  k: { symbol: 'K', names: ['k', 'kelvin'], toC: (v) => v - 273.15, fromC: (v) => v + 273.15 },
};

const UNITS = new Map();
for (const [category, units] of Object.entries(CATEGORIES)) {
  for (const [symbol, factor, ...names] of units) {
    const unit = { category, symbol, factor }; // one object per unit, shared by its names
    for (const name of names) UNITS.set(name, unit);
  }
}
for (const scale of Object.values(TEMPERATURE)) {
  const unit = { category: 'temperature', ...scale };
  for (const name of scale.names) UNITS.set(name, unit);
}

// <number> <unit> to|in|as|= <unit>
const PATTERN = /^(-?\d[\d,]*\.?\d*|-?\.\d+)\s*(.+?)\s+(?:to|in|into|as|=|->|→)\s+(.+?)\??$/i;

export function convertUnits(query) {
  const match = query.trim().match(PATTERN);
  if (!match) return null;

  const amount = Number(match[1].replace(/,/g, ''));
  // Misspellings are forgiven: "farenheit", "celcius", "kilometrs".
  const from = resolve(UNITS, unitName(match[2]));
  const to = resolve(UNITS, unitName(match[3]));
  if (!Number.isFinite(amount) || !from || !to || from.category !== to.category || from === to) return null;

  const result =
    from.category === 'temperature' ? to.fromC(from.toC(amount)) : (amount * from.factor) / to.factor;
  if (!Number.isFinite(result)) return null;

  // Nobody wants a temperature to five decimal places.
  const text = from.category === 'temperature' ? formatNumber(Math.round(result * 100) / 100) : formatNumber(result, 6);
  return {
    title: `${formatNumber(amount)} ${from.symbol} = ${text} ${to.symbol}`,
    value: text,
    icon: 'equals',
  };
}

// "°F", "degrees Fahrenheit", "Fl. Oz." → "f", "fahrenheit", "fl oz"
function unitName(text) {
  return text
    .toLowerCase()
    .replace(/°|\bdegrees?\b|\bdeg\b|\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
