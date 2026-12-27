// Günlük oyun içeriği: Petek.
// Oyun Türkiye saatine göre günde bir kez üretilir ve gün boyunca sabit kalır.
import { readFile } from "node:fs/promises";

const trDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
const enc = o => Buffer.from(JSON.stringify(o), "utf8").toString("base64").split("").reverse().join("");
function rng(seed) { let h = 2166136261; for (const c of seed) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; }
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// ---- Petek: 7 harf, ortadaki harf zorunlu, en az 4 harfli kelimeler ----
const PETEK_BLOCK = /(sik|amcık|göt|orospu|piç|yarak|taşak|meme|seks)/;
function petek(words, r) {
  const pangrams = shuffle(words.filter(w => new Set(w).size === 7 && w.length <= 10 && !PETEK_BLOCK.test(w)), r);
  for (const p of pangrams.slice(0, 400)) {
    const letters = [...new Set(p)];
    for (const center of shuffle(letters, r)) {
      const set = new Set(letters);
      const ok = words.filter(w => w.includes(center) && [...w].every(c => set.has(c)) && !PETEK_BLOCK.test(w));
      if (ok.length >= 18 && ok.length <= 70) {
        const outer = shuffle(letters.filter(c => c !== center), r);
        const score = w => (w.length === 4 ? 1 : w.length) + (new Set(w).size === 7 ? 7 : 0);
        return { center, outer, n: ok.length, max: ok.reduce((a, w) => a + score(w), 0), w: enc(ok) };
      }
    }
  }
  return null;
}

export async function dailyGames({ prev }) {
  const date = trDate();
  if (prev?.date === date && prev.petek) return { date, petek: prev.petek };          // gün içinde sabit
  const words = JSON.parse(await readFile(new URL("../data/sozluk.json", import.meta.url), "utf8"));
  return { date, petek: petek(words, rng("harman-" + date)) };
}
