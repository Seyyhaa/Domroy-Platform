/**
 * Checks that every number in an answer was in the data the model received.
 * It proves where a number comes from, not that the sentence around it is right.
 */

const khmerDigits = "០១២៣៤៥៦៧៨៩";
const latinDigits = (text: string) =>
  text.replace(/[០-៩]/g, (digit) => String(khmerDigits.indexOf(digit)));

type Found = { text: string; values: number[]; decimals: number; after: string };

/** The numbers in a text. "BKK1" is a name, so digits right after a Latin letter don't count. */
function numbersIn(text: string): Found[] {
  const plain = latinDigits(text);
  return [...plain.matchAll(/(?<![A-Za-z\d]|\d[.,])\d+(?:[.,]\d+)*/g)].map((match) => {
    const [raw] = match;
    const values = [Number(raw.replaceAll(",", ""))];
    // Khmer writes 14.104 where English writes 14,104.
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(raw)) values.push(Number(raw.replace(/[.,]/g, "")));
    return {
      text: raw,
      values: values.filter((v) => !Number.isNaN(v)),
      decimals: raw.match(/\.(\d+)$/)?.[1]?.length ?? 0,
      after: plain.slice(match.index + raw.length, match.index + raw.length + 12).trimStart(),
    };
  });
}

/** Text that people typed into a listing. A number that is only in there proves nothing. */
export const SELLER_TEXT = "seller_text";

/** Every number inside a tool result, and the length of every list. */
export function collect(value: unknown, into: Set<number>) {
  if (typeof value === "number") into.add(value);
  else if (typeof value === "string") {
    for (const { values } of numbersIn(value)) for (const v of values) into.add(v);
  } else if (Array.isArray(value)) {
    into.add(value.length);
    for (const item of value) collect(item, into);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) if (key !== SELLER_TEXT) collect(item, into);
  }
}

const scales: [word: RegExp, factor: number][] = [
  [/^(million|លាន)/i, 1_000_000],
  [/^(thousand|ពាន់)/i, 1000],
];

/** The numbers in an answer that the data does not contain. */
export function unproven(answer: string, evidence: Set<number>): string[] {
  const known = [...evidence];
  const near = (value: number, factor: number, decimals: number) =>
    known.some((k) => Math.abs(k / factor - value) <= 0.5 * 10 ** -decimals + 1e-9);
  return numbersIn(answer)
    .filter(({ values, decimals, after }) => {
      if (values.some((v) => evidence.has(v))) return false;
      const [value = NaN] = values;
      const scale = scales.find(([word]) => word.test(after))?.[1];
      if (scale) return !near(value, scale, decimals);
      // 1,760 m may be written as 1.8 km.
      if (decimals && /^(km|kilomet|គីឡូ|គ\.ម)/i.test(after)) return !near(value, 1000, decimals);
      return true;
    })
    .map(({ text }) => text);
}

/** Numbers that only count as proven when the text names the area or shop type they belong to. */
export type Row = { names: string[]; numbers: Set<number> };

const letters = (text: string) =>
  latinDigits(text.toLowerCase()).replace(/[^\p{L}\p{M}\p{N}]/gu, "");

export function rowsNamedIn(text: string, rows: Row[]): Set<number> {
  const plain = letters(text);
  const numbers = new Set<number>();
  for (const row of rows) {
    if (row.names.some((name) => plain.includes(letters(name)))) {
      for (const n of row.numbers) numbers.add(n);
    }
  }
  return numbers;
}
