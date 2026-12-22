// Time answers.
//
//   "singapore time", "time in tokyo"      → the time there now
//   "5pm london in tokyo"                  → that moment, somewhere else
//   "9:30am pst", "5pm in tokyo"           → to or from your own time
//
// Places come from the browser's own time zone list (every IANA zone is named
// after a city) plus the aliases below for cities, countries, and
// abbreviations that aren't zone names themselves. Misspelled places are
// forgiven ("singapor", "tokio").

import { DAY } from '../../shared/duration.js';
import { resolve } from '../fuzzy.js';

const ALIASES = {
  // United States
  'san francisco': 'America/Los_Angeles', sf: 'America/Los_Angeles', 'bay area': 'America/Los_Angeles',
  seattle: 'America/Los_Angeles', portland: 'America/Los_Angeles', 'las vegas': 'America/Los_Angeles',
  'san diego': 'America/Los_Angeles', la: 'America/Los_Angeles', california: 'America/Los_Angeles',
  nyc: 'America/New_York', 'new york city': 'America/New_York', boston: 'America/New_York',
  miami: 'America/New_York', atlanta: 'America/New_York', washington: 'America/New_York',
  'washington dc': 'America/New_York', philadelphia: 'America/New_York',
  austin: 'America/Chicago', dallas: 'America/Chicago', houston: 'America/Chicago',
  texas: 'America/Chicago', 'salt lake city': 'America/Denver', hawaii: 'Pacific/Honolulu',
  // Canada
  montreal: 'America/Toronto', ottawa: 'America/Toronto', calgary: 'America/Edmonton',
  // Europe
  uk: 'Europe/London', england: 'Europe/London', britain: 'Europe/London', manchester: 'Europe/London',
  edinburgh: 'Europe/London', ireland: 'Europe/Dublin', france: 'Europe/Paris',
  germany: 'Europe/Berlin', munich: 'Europe/Berlin', frankfurt: 'Europe/Berlin',
  spain: 'Europe/Madrid', barcelona: 'Europe/Madrid', italy: 'Europe/Rome', milan: 'Europe/Rome',
  netherlands: 'Europe/Amsterdam', switzerland: 'Europe/Zurich', geneva: 'Europe/Zurich',
  sweden: 'Europe/Stockholm', norway: 'Europe/Oslo', denmark: 'Europe/Copenhagen',
  portugal: 'Europe/Lisbon', poland: 'Europe/Warsaw', greece: 'Europe/Athens', turkey: 'Europe/Istanbul',
  // Middle East and Africa
  uae: 'Asia/Dubai', 'abu dhabi': 'Asia/Dubai', israel: 'Asia/Jerusalem', 'tel aviv': 'Asia/Jerusalem',
  'saudi arabia': 'Asia/Riyadh', egypt: 'Africa/Cairo', kenya: 'Africa/Nairobi',
  nigeria: 'Africa/Lagos', 'south africa': 'Africa/Johannesburg', 'cape town': 'Africa/Johannesburg',
  // Asia and Pacific
  india: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', delhi: 'Asia/Kolkata', 'new delhi': 'Asia/Kolkata',
  bangalore: 'Asia/Kolkata', bengaluru: 'Asia/Kolkata', hyderabad: 'Asia/Kolkata', chennai: 'Asia/Kolkata',
  pakistan: 'Asia/Karachi', lahore: 'Asia/Karachi', islamabad: 'Asia/Karachi',
  china: 'Asia/Shanghai', beijing: 'Asia/Shanghai', shenzhen: 'Asia/Shanghai',
  japan: 'Asia/Tokyo', osaka: 'Asia/Tokyo', korea: 'Asia/Seoul', 'south korea': 'Asia/Seoul',
  thailand: 'Asia/Bangkok', vietnam: 'Asia/Ho_Chi_Minh', hanoi: 'Asia/Ho_Chi_Minh',
  'ho chi minh': 'Asia/Ho_Chi_Minh', 'ho chi minh city': 'Asia/Ho_Chi_Minh', saigon: 'Asia/Ho_Chi_Minh',
  kolkata: 'Asia/Kolkata', calcutta: 'Asia/Kolkata', kyiv: 'Europe/Kyiv', kiev: 'Europe/Kyiv',
  indonesia: 'Asia/Jakarta', bali: 'Asia/Makassar', philippines: 'Asia/Manila',
  malaysia: 'Asia/Kuala_Lumpur', taiwan: 'Asia/Taipei',
  canberra: 'Australia/Sydney', 'new zealand': 'Pacific/Auckland', wellington: 'Pacific/Auckland',
  // Latin America
  mexico: 'America/Mexico_City', brazil: 'America/Sao_Paulo', rio: 'America/Sao_Paulo',
  argentina: 'America/Argentina/Buenos_Aires', colombia: 'America/Bogota', chile: 'America/Santiago',
  peru: 'America/Lima',
};

// Abbreviations, mapped to a zone that follows the same clock.
const ABBREVIATIONS = {
  utc: 'UTC', gmt: 'UTC', pt: 'America/Los_Angeles', pst: 'America/Los_Angeles', pdt: 'America/Los_Angeles',
  mt: 'America/Denver', mst: 'America/Denver', mdt: 'America/Denver',
  ct: 'America/Chicago', cst: 'America/Chicago', cdt: 'America/Chicago',
  et: 'America/New_York', est: 'America/New_York', edt: 'America/New_York',
  bst: 'Europe/London', cet: 'Europe/Paris', cest: 'Europe/Paris', ist: 'Asia/Kolkata',
  sgt: 'Asia/Singapore', hkt: 'Asia/Hong_Kong', jst: 'Asia/Tokyo', kst: 'Asia/Seoul',
  aest: 'Australia/Sydney', aedt: 'Australia/Sydney',
};

const UPPERCASE = new Set(['uk', 'uae', 'nyc', 'sf', 'la', ...Object.keys(ABBREVIATIONS)]);
const HERE = { zone: undefined, name: null }; // the user's own time zone

// "time in X", "what time is it in X", "current time X" …
const TIME_FIRST = /^(?:what(?:'s| is)? (?:the )?)?(?:current |local )?time(?: is it)?(?: right)?(?: now)? (?:in |at |for )?(.+?)\??$/i;
// … or "X time", "X time now"
const PLACE_FIRST = /^(.+?) (?:local |current )?time(?: right)?(?: now)?\??$/i;

// A clock time has to be unmistakable: "5pm", "5:30", "17:00", "noon".
const CLOCK = /^(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?|(noon|midday|midnight))(?=\s|$)/i;
const BETWEEN = /^(?:in |at )?(.+?)\s+(?:in|to|and|vs|->|→)\s+(.+)$/i;

let places; // place name → { zone, name }, built on first use

/** The current time somewhere. */
export function worldTime(query, now = new Date()) {
  const text = query.trim();
  const place = lookup((text.match(TIME_FIRST) ?? text.match(PLACE_FIRST))?.[1]);
  if (!place) return null;

  const time = clock(now, place.zone);
  return {
    title: `${time} in ${displayName(place.name)}`,
    detail: [dayLabel(now, place.zone), offsetLabel(place.zone, now), difference(place.zone, HERE.zone, now, 'same as you')].join(' · '),
    value: time,
    icon: 'clock',
  };
}

/** A given time in one place, shown in another. */
export function convertTime(query, now = new Date()) {
  const text = query.trim().replace(/\?$/, '');
  const stated = parseClock(text);
  if (!stated) return nowBetween(text, now);

  const rest = text.slice(stated.length).trim().replace(/\s+time$/i, '');
  let from;
  let to;
  const between = rest.match(BETWEEN);
  if (between) {
    from = lookup(between[1].replace(/\s+time$/i, ''));
    to = lookup(between[2]);
  } else if (/^(?:in|to)\s+/i.test(rest)) {
    from = HERE; // "5pm in tokyo": my 5pm, over there
    to = lookup(rest.replace(/^(?:in|to)\s+/i, ''));
  } else {
    from = lookup(rest); // "5pm tokyo": their 5pm, over here
    to = HERE;
  }
  if (!from || !to || from.zone === to.zone) return null;

  // "Today" means today in the place the time was stated for.
  const today = wallClock(from.zone, now);
  const instant = zonedInstant(from.zone, today.year, today.month, today.day, stated.hour, stated.minute);
  const time = clock(instant, to.zone);
  const dayShift = dayNumber(wallClock(to.zone, instant)) - dayNumber(today);

  return {
    title: `${time} ${whereLabel(to)}`,
    detail: [
      `${clock(instant, from.zone)} ${whereLabel(from)}`,
      dayShiftLabel(dayShift),
    ]
      .filter(Boolean)
      .join(' · '),
    value: time,
    icon: 'clock',
  };
}

// "toronto time to cape town time": no time stated, so the time it is now in
// the first place, shown in the second. The word "time" has to be there, or
// "paris to london" would read as a question about clocks.
function nowBetween(text, now) {
  if (!/\btime\b/i.test(text)) return null;
  const between = text.match(BETWEEN);
  if (!between) return null;
  const withoutTime = (part) => part.replace(/^(?:the )?(?:current )?time (?:in |at )?/i, '').replace(/\s+time(?:\s+now)?$/i, '');
  const from = lookup(withoutTime(between[1]));
  const to = lookup(withoutTime(between[2]));
  if (!from || !to || from.zone === to.zone) return null;

  const time = clock(now, to.zone);
  const dayShift = dayNumber(wallClock(to.zone, now)) - dayNumber(wallClock(from.zone, now));
  return {
    title: `${time} ${whereLabel(to)}`,
    detail: [
      `${clock(now, from.zone)} ${whereLabel(from)}`,
      dayShiftLabel(dayShift),
      difference(to.zone, from.zone, now, 'same time'),
    ]
      .filter(Boolean)
      .join(' · '),
    value: time,
    icon: 'clock',
  };
}

function dayShiftLabel(shift) {
  return shift > 0 ? 'the next day' : shift < 0 ? 'the day before' : null;
}

function parseClock(text) {
  const match = text.match(CLOCK);
  if (!match) return null;
  if (match[4]) return { hour: /midnight/i.test(match[4]) ? 0 : 12, minute: 0, length: match[0].length };

  const meridiem = match[3]?.[0].toLowerCase();
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (!meridiem && match[2] === undefined) return null; // a bare "5" isn't a time
  if (minute > 59 || (meridiem ? hour < 1 || hour > 12 : hour > 23)) return null;
  if (meridiem === 'p' && hour < 12) hour += 12;
  if (meridiem === 'a' && hour === 12) hour = 0;
  return { hour, minute, length: match[0].length };
}

function lookup(text) {
  if (!text) return null;
  if (!places) {
    places = new Map();
    const add = (name, zone) => places.set(name, { zone, name });
    for (const zone of Intl.supportedValuesOf('timeZone')) add(zone.split('/').pop().replace(/_/g, ' ').toLowerCase(), zone);
    for (const [alias, zone] of Object.entries({ ...ALIASES, ...ABBREVIATIONS })) add(alias, zone);
  }
  const name = text.toLowerCase().replace(/^the /, '').replace(/[.,]/g, '').trim();
  return resolve(places, name) ?? null;
}

function displayName(name) {
  if (UPPERCASE.has(name)) return name.toUpperCase();
  return name.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
}

function whereLabel(place) {
  return place.name ? `in ${displayName(place.name)}` : 'your time';
}

function clock(date, zone) {
  return new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(date);
}

function dayLabel(date, zone) {
  return new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: 'long', month: 'short', day: 'numeric' }).format(date);
}

// "GMT+8"
function offsetLabel(zone, now) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(now);
  return parts.find((part) => part.type === 'timeZoneName')?.value;
}

// How far `zone` is from `base`: "13 hours ahead", "3.5 hours behind", or
// `same` when their clocks agree.
function difference(zone, base, now, same) {
  const minutes = offsetMinutes(zone, now) - offsetMinutes(base, now);
  if (!minutes) return same;
  const hours = Math.abs(minutes) / 60;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ${minutes > 0 ? 'ahead' : 'behind'}`;
}

// The date and time a clock on the wall in `zone` shows at `date`.
function wallClock(zone, date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

function offsetMinutes(zone, date) {
  const wall = wallClock(zone, date);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

// The moment a wall clock in `zone` reads the given date and time. The second
// pass corrects for a daylight-saving change between the guess and the answer.
function zonedInstant(zone, year, month, day, hour, minute) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  let instant = naive - offsetMinutes(zone, new Date(naive)) * 60000;
  instant = naive - offsetMinutes(zone, new Date(instant)) * 60000;
  return new Date(instant);
}

function dayNumber({ year, month, day }) {
  return Date.UTC(year, month - 1, day) / DAY;
}
