// Typo tolerance.
//
// For names the palette knows (units, currencies, places), `resolve` finds
// the intended one: "farenheit" → fahrenheit, "singapor" → singapore.
// For searching tabs and history, `isTypoOf` says whether a typed word could
// be a slip of a word on the page: "gihtub" ~ github, "calender" ~ calendar.

const MIN_LENGTH = 5; // shorter words are too easy to turn into something else

/** Exact lookup first, then the closest key within a typo or two. */
export function resolve(map, word) {
  return map.get(word) ?? closestValue(map, word);
}

/**
 * Whether `typed` is within a typo of `word`, or of the start of it, since
 * people are usually still typing: "calen" and "calne" both reach "calendar".
 */
export function isTypoOf(typed, word) {
  if (typed.length < MIN_LENGTH || typed[0] !== word[0]) return false;
  const allowed = allowance(typed);
  if (word.length < typed.length - allowed) return false;
  const target = word.length > typed.length + allowed ? word.slice(0, typed.length) : word;
  return editDistance(typed, target) <= allowed;
}

// One typo is forgiven from 5 letters, two from 8.
function allowance(word) {
  return word.length >= 8 ? 2 : 1;
}

// The first letter has to be right, and if two different things are equally
// close it declines to guess.
function closestValue(map, word) {
  if (word.length < MIN_LENGTH) return undefined;
  const allowed = allowance(word);

  let best;
  let bestDistance = allowed + 1;
  let ambiguous = false;
  for (const [key, value] of map) {
    if (key[0] !== word[0] || Math.abs(key.length - word.length) > allowed) continue;
    const distance = editDistance(word, key);
    if (distance < bestDistance) {
      [best, bestDistance, ambiguous] = [value, distance, false];
    } else if (distance === bestDistance && value !== best) {
      ambiguous = true;
    }
  }
  return ambiguous ? undefined : best;
}

// Optimal string alignment distance: insertions, deletions, substitutions,
// and swaps of neighbouring letters each cost one.
function editDistance(a, b) {
  let twoBack = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], twoBack[j - 2] + 1);
      }
    }
    [twoBack, previous] = [previous, current];
  }
  return previous[b.length];
}
