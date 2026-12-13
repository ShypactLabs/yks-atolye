import { commandNames, parseCommand } from "./study";
export type VoiceSettings = {
  autoStart: boolean;
  deviceId: string;
  gain: number;
  confidence: number;
  commandsOnly: boolean;
  prefix: boolean;
  aliases: Record<string, string>;
};
export const defaultVoiceSettings: VoiceSettings = {
  autoStart: true,
  deviceId: "",
  gain: 1.3,
  confidence: 0.65,
  commandsOnly: true,
  prefix: false,
  aliases: {},
};
export function voiceKey(text: string) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function voiceGrammar(settings: VoiceSettings) {
  const numbers = [
    "bir",
    "iki",
    "üç",
    "dört",
    "beş",
    "altı",
    "yedi",
    "sekiz",
    "dokuz",
    "on",
    "on bir",
    "on iki",
    "on üç",
    "on dört",
    "on beş",
    "yirmi",
    "otuz",
    "kırk",
    "elli",
    "yüz",
  ];
  const phrases = [
    ...commandNames.filter((n) => n !== "çizgi"),
    "düz çizgi",
    ...Object.keys(settings.aliases),
    ...numbers.map((n) => "sayfa " + n),
    "a",
    "be",
    "ce",
    "de",
    "e",
    "a şıkkı",
    "be şıkkı",
    "ce şıkkı",
    "de şıkkı",
    "e şıkkı",
    "cevap be",
    "cevap ce",
    "cevap de",
  ];
  return JSON.stringify([
    ...new Set([
      ...phrases,
      ...phrases.map((p) => "atölye " + p),
      "sus",
      "[unk]",
    ]),
  ]);
}
export function resolveVoice(
  text: string,
  confidence: number,
  settings: VoiceSettings,
): { command: string | null; reason: string } {
  let key = voiceKey(text);
  if (!key || key.includes("unk"))
    return { command: null, reason: "Anlaşılmadı" };
  if (confidence < settings.confidence)
    return { command: null, reason: "Belirsiz ses; işlem uygulanmadı" };
  if (settings.prefix && !/^atölye\s/.test(key) && key !== "sus")
    return { command: null, reason: "“Atölye” ön eki bekleniyor" };
  key = key.replace(/^atölye\s+/, "");
  const command = settings.aliases[key] || key;
  if (key === "çizgi" && !settings.aliases[key])
    return { command: null, reason: "Çizgi için düz çizgi de" };
  if (command === "düz çizgi") return { command: "çizgi", reason: "Uygulandı" };
  if (command === "sil") return { command: "silgi", reason: "Silgi seçildi" };
  if (parseCommand(command)) return { command, reason: "Uygulandı" };
  if (confidence >= 0.78 && command.length >= 4 && !command.includes(" ")) {
    const matches = [
      "kalem",
      "silgi",
      "fosfor",
      "formül",
      "ileri",
      "önceki",
      "defter",
      "dönüştür",
    ].filter((candidate) => oneEdit(command, candidate));
    if (matches.length === 1)
      return { command: matches[0], reason: "Yakın komut: " + matches[0] };
  }
  return { command: null, reason: "Uygulama komutu bulunamadı" };
}
export function readVoiceSettings(): VoiceSettings {
  try {
    const s = JSON.parse(localStorage.getItem("yks-voice-v2") || "{}");
    return {
      ...defaultVoiceSettings,
      ...s,
      gain: Math.min(3, Math.max(0.5, Number(s.gain) || 1.3)),
      confidence: Math.min(0.95, Math.max(0.4, Number(s.confidence) || 0.65)),
      aliases: s.aliases && typeof s.aliases === "object" ? s.aliases : {},
    };
  } catch {
    return { ...defaultVoiceSettings };
  }
}

function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return oneEdit(b, a);
  let i = 0,
    j = 0,
    edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length === b.length) i++;
    j++;
  }
  return edits + b.length - j === 1;
}
