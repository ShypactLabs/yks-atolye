import type { Reading } from "../mathAssist";

const vocabulary = [
  "organel",
  "organeller",
  "ribozom",
  "mitokondri",
  "kloroplast",
  "çekirdek",
  "sitoplazma",
  "hücre",
  "zar",
  "golgi",
  "enzim",
  "protein",
  "glikoz",
  "fotosentez",
  "solunum",
  "difüzyon",
  "osmoz",
  "kromozom",
  "mutasyon",
  "atom",
  "molekül",
  "çözelti",
  "bileşik",
  "element",
  "elektron",
  "nötron",
  "kuvvet",
  "ivme",
  "enerji",
  "sürtünme",
  "momentum",
  "potansiyel",
  "basınç",
  "paragraf",
  "anlatım",
  "yüklem",
  "sözcük",
  "kavram",
  "üçgen",
  "çember",
  "denklem",
];
const normalize = (word: string) =>
  word
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

function differences(a: string, b: string) {
  let costs = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, x] of [...a].entries()) {
    const row = [i + 1];
    for (const [j, y] of [...b].entries())
      row.push(
        Math.min(costs[j + 1] + 1, row[j] + 1, costs[j] + Number(x !== y)),
      );
    costs = row;
  }
  return costs[b.length];
}

export function handwritingWord(
  readings: Reading[],
  strokeCount: number,
  initialRound = false,
) {
  if (strokeCount < 3) return null;
  for (const reading of readings.slice(0, 5)) {
    const raw = reading.text;
    if (!reading.complete || /[=+*/_^]|\\[a-z]+|[1-9]/i.test(raw)) continue;
    // The formula model can dress a handwritten O as 0 and insert brackets.
    const letters = normalize(
      raw.replace(/^\s*0(?=\s*[a-z({])/i, "o").replace(/[\s(){}]/g, ""),
    );
    if (!/^[a-z]{4,24}$/.test(letters)) continue;
    const matches = vocabulary
      .map((word) => ({
        word,
        distance: differences(letters, normalize(word)),
      }))
      .sort((a, b) => a.distance - b.distance);
    const [first, second] = matches;
    if (
      first.distance === 0 ||
      (first.distance <= 1 &&
        letters.length >= 5 &&
        second.distance > first.distance)
    )
      return {
        text: first.word,
        exact: first.distance === 0 && reading.score > -0.55,
      };
  }
  if (initialRound && strokeCount >= 6) {
    // The expression decoder sometimes returns only the right end of a word.
    // Require the independently observed first O and a unique length-compatible term.
    for (const reading of readings.slice(0, 5)) {
      if (!reading.complete || reading.score < -0.45) continue;
      const tail = normalize(reading.text.replace(/\s/g, ""));
      if (!/^[a-z]{4,7}$/.test(tail)) continue;
      const matches = vocabulary.filter((word) => {
        const key = normalize(word);
        return (
          key.startsWith("o") &&
          key.endsWith(tail) &&
          key.length > tail.length &&
          Math.abs(key.length - strokeCount) <= 1
        );
      });
      if (matches.length === 1) return { text: matches[0], exact: false };
    }
  }
  return null;
}

export function couldBeWord(readings: Reading[], strokes: number) {
  return (
    strokes >= 4 &&
    !!readings[0] &&
    !/[=+*/_^]|\\[a-z]+|[1-9]/i.test(readings[0].text) &&
    (readings[0].text.match(/\p{L}/gu) || []).length >= 3
  );
}
