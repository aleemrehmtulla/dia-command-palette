// A small calculator: "1 + 1" → 2. Hand-written parser, no eval.
//
// Supports + - * / ^, parentheses, unary minus, decimals, × ÷ and "x" as
// multiply, % as a percent sign (50% → 0.5, "20% of 150") or, between two
// numbers, as the remainder (10 % 3 → 1). A percentage added or subtracted
// is taken of what came before it (100 - 10% → 90).

import { formatNumber } from './index.js';

const OPERATOR = /[+\-*/^%×÷x]/i;
// Things that parse as arithmetic but almost never are: dates and phone
// numbers such as 2026-12-21 or 555-867-5309.
const LOOKS_LIKE_DATE_OR_PHONE = /^\d+([-/.]\d+){2,}$/;
// "0x10" is sixteen in hex, not zero times ten.
const LOOKS_LIKE_HEX = /(^|[^\d.])0x\d/i;

/**
 * Answers only when the whole query is a valid expression with at least one
 * operator and a finite result.
 */
export function calculate(query) {
  const typed = query.trim().replace(/=$/, '').trim();
  const source = typed.replace(/%\s*of\s+/gi, '% * ');
  if (!/^[\d\s.,()+\-*/^%×÷x]+$/i.test(source)) return null;
  if (!/\d/.test(source) || !OPERATOR.test(source)) return null;
  if (LOOKS_LIKE_DATE_OR_PHONE.test(source) || LOOKS_LIKE_HEX.test(source)) return null;

  try {
    const parser = new Parser(source);
    const value = parser.expression();
    if (!parser.done() || !Number.isFinite(value)) return null;
    const text = formatNumber(value);
    return { title: `${typed} = ${text}`, value: text, icon: 'equals' };
  } catch {
    return null;
  }
}

// expression := term (('+' | '-') term)*
// term       := factor (('*' | '/' | '%') factor)*
// factor     := '-' factor | postfix ('^' factor)?
// postfix    := primary '%'?
// primary    := number | '(' expression ')'
//
// The minus binds looser than the power, so -2^2 is -4, and a % with a
// number or bracket after it is the remainder rather than a percent sign.
class Parser {
  constructor(source) {
    // "1,000" is a grouped number; drop the commas before tokenising.
    const ungrouped = source.replace(/(\d),(?=\d{3})/g, '$1');
    this.tokens = ungrouped.match(/\d*\.?\d+|[()+\-*/^%×÷x]/gi) ?? [];
    this.index = 0;
    // Anything the tokeniser skipped (a stray comma or dot) makes it invalid.
    if (this.tokens.join('') !== ungrouped.replace(/\s+/g, '')) {
      throw new SyntaxError('unexpected character');
    }
  }

  done() {
    return this.index === this.tokens.length;
  }

  peek() {
    return this.tokens[this.index]?.toLowerCase();
  }

  take(...options) {
    if (!options.includes(this.peek())) return null;
    return this.tokens[this.index++].toLowerCase();
  }

  expression() {
    let value = this.term();
    for (let op; (op = this.take('+', '-')); ) {
      const right = this.percentOf(value) ?? this.term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  // "100 - 10%" takes ten percent of the hundred, as a pocket calculator
  // does. Only a bare percentage counts: "100 - 10% * 2" is plain arithmetic.
  percentOf(value) {
    const [number, percent, next] = this.tokens.slice(this.index, this.index + 3);
    if (!/\d/.test(number ?? '') || percent !== '%' || ![undefined, ')', '+', '-'].includes(next)) return null;
    this.index += 2;
    return (value * Number(number)) / 100;
  }

  term() {
    let value = this.factor();
    for (let op; (op = this.take('*', '/', '×', '÷', 'x', '%')); ) {
      const right = this.factor();
      if (op === '%') value %= right;
      else value = op === '/' || op === '÷' ? value / right : value * right;
    }
    return value;
  }

  factor() {
    if (this.take('-')) return -this.factor();
    const base = this.postfix();
    return this.take('^') ? base ** this.factor() : base;
  }

  postfix() {
    const value = this.primary();
    const isRemainder = /^[\d.(]/.test(this.tokens[this.index + 1] ?? '');
    return !isRemainder && this.take('%') ? value / 100 : value;
  }

  primary() {
    if (this.take('(')) {
      const value = this.expression();
      if (!this.take(')')) throw new SyntaxError('missing )');
      return value;
    }
    const token = this.tokens[this.index++];
    if (token === undefined || !/\d/.test(token)) throw new SyntaxError('expected a number');
    return Number(token);
  }
}
