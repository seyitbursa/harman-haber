import { readFile } from "node:fs/promises";

const DAY = 864e5;
const MAX = 20;
const vendors = [
  { id: "kitapyurdu", name: "Kitapyurdu", url: "https://www.kitapyurdu.com/cok-satan-kitaplar/haftalik/1.html", parse: parseKitapyurdu },
  { id: "dr", name: "D&R", url: "https://www.dr.com.tr/haftanin-en-cok-satan-kitaplari", parse: parseDR }
];
const entities = { amp: "&", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", hellip: "…" };
const clean = value => String(value ?? "").replace(/<[^>]*>/g, " ").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
  if (code[0] !== "#") return entities[code.toLowerCase()] ?? m;
  const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
}).replace(/\s+/gu, " ").trim().slice(0, 200);
const normal = value => value.toLocaleLowerCase("tr").normalize("NFC").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function productLink(value, page) {
  try {
    const url = new URL(value, page);
    if (url.protocol !== "https:" || url.origin !== new URL(page).origin || url.username || url.password || !url.pathname.startsWith("/kitap/")) return null;
    url.search = ""; url.hash = "";
    return url.href;
  } catch { return null; }
}
function ranked(rows) {
  const chosen = rows.filter(x => Number.isInteger(x.rank) && x.rank >= 1 && x.rank <= MAX).sort((a,b) => a.rank - b.rank);
  if (chosen.length !== MAX || chosen.some((x,i) => x.rank !== i + 1 || !x.id || !x.title || !x.url) || new Set(chosen.map(x => x.id)).size !== MAX) throw new Error("İlk 20 sıra doğrulanamadı");
  return chosen;
}
export function parseKitapyurdu(html) {
  const sections = html.split(/<div\b[^>]*\bclass="ky-product"[^>]*\bdata-product-id="(\d+)"[^>]*>/gi);
  const rows = [];
  for (let i = 1; i < sections.length; i += 2) {
    const part = sections[i+1];
    const title = part.match(/<a\b[^>]*\bclass="ky-product-title"[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
    const author = part.match(/<span\b[^>]*\bclass="ky-product-author"[^>]*>([\s\S]*?)<\/span>/i);
    rows.push({ id: sections[i], rank: Number(part.match(/\bclass="ky-product-order-label"[^>]*\bdata-order="(\d+)"/i)?.[1]),
      title: clean(title?.[2]), author: clean(author?.[1]), url: title ? productLink(title[1], vendors[0].url) : null });
  }
  return ranked(rows);
}
export function parseDR(json) {
  if (json?.IsSuccess !== true || !Array.isArray(json.Data)) throw new Error("D&R sıralama verisi yok");
  return ranked(json.Data.map(p => ({ id: String(p.Id || ""), rank: Number(p.CurrentRank), title: clean(p.WebName || p.Name),
    author: clean((Array.isArray(p.PersonProducts) ? p.PersonProducts : []).filter(a => a.PersonGroupNameCode === "Yazar")
      .map(a => [a.PersonFirstName, a.PersonLastName].filter(Boolean).join(" ")).join(", ")),
    url: productLink(p.Url || p.SeName, vendors[1].url) })));
}
export function weekOf(date) {
  const shifted = new Date(date.getTime() + 3 * 3600e3);
  shifted.setUTCDate(shifted.getUTCDate() - (shifted.getUTCDay() + 6) % 7);
  return shifted.toISOString().slice(0,10);
}
async function getSource(v) {
  const url = v.id === "dr" ? new URL("/Product/GetTopSellingProducts", v.url) : v.url;
  const opts = v.id === "dr" ? { method: "POST", body: "", headers: {
    Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded",
    "X-Requested-With": "XMLHttpRequest", Referer: v.url
  } } : { headers: { Accept: "text/html", "Accept-Language": "tr-TR,tr;q=0.9" } };
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(9000) });
  if (!r.ok || new URL(r.url).origin !== new URL(v.url).origin) throw new Error("HTTP " + r.status);
  return v.parse(v.id === "dr" ? await r.json() : await r.text());
}
export function bookCard(state, now = new Date()) {
  const latest = weekOf(now), previous = weekOf(new Date(now.getTime() - 7*DAY));
  const available = vendors.map(v => ({...v, current: state?.[v.id]?.current, previous: state?.[v.id]?.previous}));
  const week = available.some(v => v.current?.week === latest) ? latest : previous;
  const sources = available.filter(v => v.current?.week === week);
  if (!sources.length) return null;
  const map = new Map();
  for (const s of sources) {
    const old = s.previous?.week === weekOf(new Date(Date.parse(week) - 7*DAY))
      && Date.parse(s.current.observedAt) - Date.parse(s.previous.observedAt) >= 6*DAY ? s.previous.rows : null;
    for (const row of s.current.rows) {
      // Exact normalized title AND author only; never merge different books with the same title.
      const key = row.author ? normal(row.title) + "|" + normal(row.author) : s.id + ":" + row.id;
      const book = map.get(key) || { title:row.title, author:row.author, ranks:[] };
      if (book.ranks.some(r => r.source === s.id)) continue;
      const rankBefore = old?.find(r => r.id === row.id)?.rank;
      book.ranks.push({ source:s.id, rank:row.rank, url:row.url,
        movement: rankBefore ? rankBefore - row.rank : old ? "new" : null });
      map.set(key, book);
    }
  }
  const score = book => book.ranks.reduce((sum,r) => sum + 1 / r.rank, 0);
  const items = [...map.values()].sort((a,b) => b.ranks.length - a.ranks.length || score(b) - score(a) || a.title.localeCompare(b.title,"tr")).slice(0,5);
  return { week, stale: week !== latest, sources:sources.map(s => ({ id:s.id, name:s.name, url:s.url, observedAt:s.current.observedAt })), items };
}
export async function weeklyBooks({ previous, now = new Date(), load = getSource } = {}) {
  let seed;
  try { seed = JSON.parse(await readFile(new URL("../data/books-seed.json", import.meta.url), "utf8")); } catch {}
  const week = weekOf(now), previousWeek = weekOf(new Date(now.getTime() - 7*DAY));
  const pairs = await Promise.all(vendors.map(async v => {
    const p = previous?.[v.id] || seed?.[v.id] || {};
    if (p.current?.week === week || (p.attemptWeek === week && now.getTime() - Date.parse(p.attemptAt) < 6*3600e3)) return [v.id, p];
    const attempt = { attemptWeek:week, attemptAt:now.toISOString() };
    try {
      const rows = ranked(await load(v));
      return [v.id, { ...attempt, current:{ week, observedAt:now.toISOString(), rows }, previous:p.current?.week === previousWeek ? p.current : null }];
    } catch (err) {
      console.warn("Kitap Gündemi / " + v.name + ": " + err.message);
      return [v.id, { ...p, ...attempt }];
    }
  }));
  const state = Object.fromEntries(pairs);
  return { state, card:bookCard(state,now) };
}
