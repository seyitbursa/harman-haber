// Bülten için uluslararası teknoloji, yapay zekâ ve bilim haberleri havuzu.
// 3 saatte bir toplanır, son 8 günü saklar (akışlar yalnızca son birkaç günü verdiği için haftanın tamamı birikir).
import Parser from "rss-parser";
import { readFile } from "node:fs/promises";
const AI = /\b(AI|A\.I\.|artificial intelligence|OpenAI|ChatGPT|Anthropic|Claude|Gemini|DeepMind|LLM|chatbot|Copilot|Grok|xAI|Mistral|DeepSeek|machine learning|neural|agentic|AGI|Llama)\b/i;
const strip = s => (s || "").replace(/<[^>]+>/g, " ").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim();
export async function collectIntl({ prev, force, log = console.log }) {
  const pool = (prev?.items || []).filter(i => Date.now() - new Date(i.d) < 8 * 864e5);
  if (!force && prev?.at && Date.now() - new Date(prev.at) < 3 * 3600e3) return { at: prev.at, items: pool };
  const cfg = JSON.parse(await readFile(new URL("../data/bulten-kaynaklar.json", import.meta.url), "utf8")).kaynaklar;
  const parser = new Parser({ timeout: 15000, headers: { "User-Agent": "Mozilla/5.0 (HarmanHaber; +https://harmanhaber.app)" } });
  const have = new Set(pool.map(i => i.u)); let added = 0, failed = [];
  await Promise.all(cfg.map(async f => {
    try {
      const feed = await parser.parseURL(f.url);
      for (const it of feed.items || []) {
        const u = (it.link || "").split("?")[0]; if (!u || have.has(u)) continue;
        const d = it.isoDate || it.pubDate; if (!d || Date.now() - new Date(d) > 8 * 864e5) continue;
        const t = strip(it.title); if (!t) continue;
        const sn = strip(it.contentSnippet || it.summary || it.content).slice(0, 320);
        const tur = f.tur === "teknoloji" && AI.test(t + " " + sn) ? "yapayzeka" : f.tur;
        pool.push({ t, u, s: f.ad, d: new Date(d).toISOString(), sn, tur }); have.add(u); added++;
      }
    } catch (e) { failed.push(f.id); }
  }));
  log(`Dünya havuzu: ${added} yeni, toplam ${pool.length}${failed.length ? "; erişilemeyen: " + failed.join(", ") : ""}.`);
  return { at: new Date().toISOString(), items: pool.slice(-900) };
}
