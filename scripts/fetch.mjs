// RSS kaynaklarını çeker, birleştirir ve public/news.json dosyasını üretir.
import Parser from "rss-parser";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { cluster, mergeByGist, mergeSplit } from "./cluster.mjs";
import { getMarkets } from "./markets.mjs";
import { weeklyBooks } from "./books.mjs";
import { trendingTopics, matchTopic, SENSITIVE, coherent } from "./topics.mjs";
import { getXTrends } from "./xtrends.mjs";
import { getQuakes } from "./quakes.mjs";
import { notify, previousJson } from "./notify.mjs";
import { addGists, addTopicSummaries, addContrasts, addNeutralTitles, addHighlights, callGeminiRaw, articleText } from "./summarize.mjs";
import { resmiGazete } from "./resmigazete.mjs";
import { addOrigins } from "./origin.mjs";
import { factChecks } from "./factcheck.mjs";
import { dailyWord } from "./wordgame.mjs";
import { dailyGames } from "./games.mjs";
import { dailyGames2 } from "./games2.mjs";
import { getYoutube } from "./youtube.mjs";
import { getSports } from "./sports.mjs";
import { googleTrends, wikiTop, spotifyTR, youtubeTrendTR } from "./trends.mjs";
import { buildStatic, writeBulletins, writeRakamlar } from "./static.mjs";
import { weeklyBulletin } from "./bulletin.mjs";
import { collectIntl } from "./intl.mjs";
import { mgmWarnings, localNews } from "./local.mjs";
import { socialPost } from "./social.mjs";

const MAX_PER_FEED = 30;          // her akıştan en fazla
const MAX_AGE_HOURS = 48;         // bundan eski haberler atılır
const MAX_TOTAL = 900;
const SUMMARY_LEN = 220;

const config = JSON.parse(await readFile(new URL("../feeds.json", import.meta.url), "utf8"));

const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    "Accept": "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9"
};
const parser = new Parser({
  customFields: { item: [["media:content", "mediaContent", { keepArray: true }], ["media:thumbnail", "mediaThumb"], ["image", "image"]] }
});

// URL yolundaki ve RSS kategorilerindeki ipuçlarıyla kategori tahmini
const RULES = [
  ["spor",      /\b(spor|futbol|basketbol|voleybol|super-?lig|süper lig|transfer)\b/i],
  ["magazin", /\bmagazin\b/i],
  ["kultur",    /\b(kultur sanat|kültür sanat|kultur|kültür|sanat|kitap sanat|kitap|sinema|tiyatro)\b/i],
  ["saglik",    /\b(?:saglik|sağlık|health|tıp)\b/i],
  ["ekonomi",   /\b(ekonomi|finans|borsa|piyasa|dolar|altin|altın|enflasyon|is-dunyasi|iş dünyası)\b/i],
  ["dunya",     /\b(dunya|dünya|world|uluslararasi|uluslararası)\b/i],
  ["teknoloji", /\b(teknoloji|tekno|bilim|bilim-teknoloji|yapay-zeka|yapay zeka|otomobil)\b/i],
  ["siyaset",   /\b(siyaset|politika|meclis|tbmm|secim|seçim)\b/i],
];
// Yapay zekâ haberleri tüm akışlardan ayıklanır (başlıkta ya da özetin ilk cümlesinde geçiyorsa)
const AI = /(yapay\s*zek[aâ]|\bAI\b|\bA\.I\.|chatgpt|openai|\bgemini\b|\bclaude\b|anthropic|copilot|\bllm\b|dil modeli|makine öğren|derin öğren|deepfake|deepseek|\bgrok\b|mistral ai|\bsora\b|nöral ağ|üretken zek|t3ai|yapay genel zek)/i;
function guessCategory(item, fallback) {
  const title = (item.title || "").toLocaleLowerCase("tr");
  if (/sağlık kontrol/.test(title) && /transfer|forvet|futbolcu|basketbolcu|kaleci|oyuncu|imza|kulüb/.test(title)) return "spor";
  if (fallback === "saglik" || fallback === "kultur") return fallback;
  // Girişim ve yatırım haberleri (yapay zekâ girişimlerinin yatırım haberleri de burada)
  if (fallback === "girisim" || INVEST.test(item.title || "")) return "girisim";
  if (AI.test(item.title || "") || /yapay\s*zek[aâ]/i.test((item.contentSnippet || "").split(/[.!?…]\s/)[0])) return "yapayzeka";
  if (fallback !== "gundem") return fallback;
  let path = "";
  try { path = new URL(item.link).pathname.split("/").slice(0, 3).join(" "); } catch {}
  const cats = (item.categories || []).map(c => (typeof c === "string" ? c : c?._ || "")).join(" ");
  const hay = (path + " " + cats).replace(/[-_]/g, " ");
  for (const [cat, re] of RULES) if (re.test(hay)) return cat;
  // Akışların çoğu siyaset haberini "gündem" altında veriyor: başlıktan tanı (partiler, Meclis, seçim, siyasetçiler)
  if (/\bmhrs\b|e-nabız|aile hekim|halk sağlığı|sağlık bakan|aşılama|kanser tarama|klinik araştırma|klinik çalışma|tıbbi araştırma/.test(title)) return "saglik";
  if (POLITICS.test(item.title || "") && !SPORTY.test(item.title || "")) return "siyaset";
  if (CULTURE.test(item.title || "") && !SPORTY.test(item.title || "") && !/(eşi|sevgilis|aşk|boşan|nikah|düğün|hamile|bikini|paylaşım yaptı)/i.test(item.title || "")) return "kultur";
  return fallback;
}
const SPORTY = /(spor\b|\bkulüb|Galatasaray|Fenerbahçe|Beşiktaş|Trabzonspor|Gençlerbirliği|Başakşehir|\bmaç|transfer|teknik direktör|federasyon|\bTFF\b|\blig\b)/i;
const INVEST = /(yatırım aldı|yatırım turu|yatırım turunu|tohum yatırım|ön tohum|\bseri [A-E]\b|değerleme üzerinden|girişim sermayesi|melek yatırım|\bfonunun ilk kapanış|fon(u)? (kurdu|topladı)|exit gerçekleştir|girişimi .*satın al|startup|girişim(i|ler)? .*(milyon|milyar) (dolar|euro|TL))/i;
// Başlıktan yatırım tutarı ve tur bilgisi
function parseInvest(t, usdTry) {
  // Değerleme tutarını değil, yatırım/fon tutarını al
  const all = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(milyon|milyar)\s*(dolar|euro|avro|TL|lira|sterlin)\w*/gi)];
  const m = all.find(x => !/^\s*değerleme/i.test(t.slice(x.index + x[0].length, x.index + x[0].length + 14)) && !/değerleme\w*\s*$/i.test(t.slice(Math.max(0, x.index - 16), x.index))) || null; if (!m) return null;
  const n = parseFloat(m[1].replace(".", "").replace(",", ".")) * (/milyar/i.test(m[2]) ? 1000 : 1);
  const cur = m[3].toLowerCase(), rate = /euro|avro/.test(cur) ? 1.08 : /sterlin/.test(cur) ? 1.27 : /tl|lira/.test(cur) ? 1 / (usdTry || 40) : 1;
  const tur = (t.match(/\b(ön tohum|tohum|pre-seed|seed|seri [A-E]|halka arz)\b/i) || [])[1] || (/fon/i.test(t) && /kapanış|topladı/i.test(t) ? "Fon" : /satın al/i.test(t) ? "Satın alma" : null);
  return { amt: m[1] + " " + m[2].toLowerCase() + " " + (/avro/.test(cur) ? "euro" : cur === "lira" ? "TL" : m[3]), usd: Math.round(n * rate * 10) / 10, tur: tur ? tur.replace(/^seri/i, "Seri").replace(/^tohum/i, "Tohum").replace(/^ön tohum/i, "Ön tohum") : null };
}
// Kültür ve sanat: sergi, tiyatro, sinema, müzik, edebiyat, müze ve arkeoloji
const CULTURE = /(\bsergi(si|sinde|ler)?\b|bienal|tiyatro|opera\b|\bbale\b|senfoni|orkestra|\bkonser|caz festival|film festival|sinema|vizyona gir|belgesel film|\bgala\b|altın portakal|altın koza|oscar|cannes|berlinale|venedik film|\broman(ı|ın|ıyla)?\b|şiir|edebiyat|kitap fuar|\byazar(ı)? .*(kitab|roman)|ressam|heykel|müze(si|sinde|ler)?\b|arkeolo|antik kent|\bkazı(lar|sında)?\b|restorasyon|tarihi eser|el yazma|unesco|grammy|albüm(ü|ünü)?\b)/i;
const POLITICS = /(\bAK Parti|\bAKP\b|\bCHP\b|\bMHP\b|İYİ Parti|DEM Parti|Yeniden Refah|Yeni Parti|Zafer Partisi|Saadet Partisi|Gelecek Partisi|DEVA Partisi|\bTİP\b|milletvekil|\bTBMM\b|\bMeclis|Genel Başkan|kurultay|erken seçim|seçim anket|\bseçim|kabine|anayasa|kanun teklifi|grup toplantısı|Cumhurbaşkanı Erdoğan|\bErdoğan|Bahçeli|Özgür Özel|İmamoğlu|Mansur Yavaş|Davutoğlu|Babacan|Dervişoğlu|Erbakan|muhalefet|iktidar|partiye geç|rozet tak|belediye başkanı.*(?:parti|istifa|geçti)|fezleke|dokunulmazlık)/i;

function sanitize(xml) {
  return xml
    .replace(/<(?!!\[CDATA\[|!--)[^>]+>/g, tag => tag.replace(/(\s[\w:-]+=)([^"'\s>][^\s>]*)/g, '$1"$2"'))
    .replace(/<\/enclosure>/g, "")
    .replace(/<enclosure([^>]*?)\/?>/g, "<enclosure$1/>")     // kapatılmamış enclosure etiketleri
    .replace(/&(?!(?:[a-zA-Z]+|#\d+|#x[\da-fA-F]+);)/g, "&amp;");
}
const absolute = u => (typeof u === "string" && u.startsWith("//")) ? "https:" + u : u;

function pickImage(item) {
  const fromArr = a => Array.isArray(a) ? a.map(x => x?.$?.url).find(Boolean) : null;
  return item.enclosure?.url && /image|jpe?g|png|webp/i.test(item.enclosure.type || item.enclosure.url) ? item.enclosure.url
    : fromArr(item.mediaContent)
    || item.mediaThumb?.$?.url
    || (typeof item.image === "string" ? item.image : item.image?.url)
    || (item.content || item["content:encoded"] || "").match(/<img[^>]+src=["']([^"']+)/i)?.[1]
    || null;
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—" };
const decode = t => t
  .replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
function clean(text = "") {
  const t = decode(decode(text)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > SUMMARY_LEN ? t.slice(0, SUMMARY_LEN).replace(/\s+\S*$/, "") + "…" : t;
}
const norm = s => s.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

// Saat dilimi belirtilmemiş tarihler ("2026-11-18 16:30:00") Türkiye saati kabul edilir; ileri tarihler şimdiye çekilir
function parseDate(pub, iso) {
  let d;
  if (pub && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(pub.trim())) d = new Date(pub.trim().replace(" ", "T") + "+03:00");
  else d = new Date(iso || pub || Date.now());
  if (isNaN(d)) d = new Date();
  return d > new Date() ? new Date() : d;
}

const cutoff = Date.now() - MAX_AGE_HOURS * 3600e3;
const errors = [];

const results = await Promise.allSettled(config.feeds.map(async f => {
  // Akışı kendimiz indirip küçük XML hatalarını (tırnaksız öznitelik, "//" ile başlayan adres) düzeltiyoruz
  const once = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(f.url, { headers: HEADERS, signal: ctrl.signal, redirect: "follow" });
      if (!r.ok) throw new Error("Status code " + r.status);
      return parser.parseString(sanitize(await r.text()));
    } finally { clearTimeout(timer); }
  };
  // Bazı siteler (ör. Euronews) ara sıra isteği reddediyor: 3 saniye bekleyip bir kez daha dene
  let feed;
  try { feed = await once(); }
  catch { await new Promise(r => setTimeout(r, 3000)); feed = await once(); }
  // Google News akışları: başlıktaki " - Kaynak" ekini at, HTML bağlantı listesi olan özeti kullanma
  if (f.gnews) feed.items.forEach(it => {
    it.title = (it.title || "").replace(new RegExp("\\s+-\\s+[^-]*" + (f.suffix ? "" : "") + "$"), "").trim();
    it.contentSnippet = ""; it.content = ""; it.summary = "";
  });
  return feed.items.slice(0, MAX_PER_FEED).map(it => {
    const date = parseDate(it.pubDate, it.isoDate);
    return {
      title: clean(it.title || ""),
      summary: clean(it.contentSnippet || it.summary || it.content || ""),
      url: absolute(it.link),
      image: absolute(pickImage(it)),
      source: f.source,
      category: guessCategory(it, f.category),
      date: date.toISOString()
    };
  });
}));

const seen = new Set();
let items = [];
results.forEach((r, i) => {
  if (r.status === "rejected") { errors.push({ url: config.feeds[i].url, error: String(r.reason?.message || r.reason) }); return; }
  for (const it of r.value) {
    if (!it.title || !it.url) continue;
    if (new Date(it.date).getTime() < cutoff) continue;
    const key = norm(it.title);
    if (seen.has(key) || seen.has(it.url)) continue;
    seen.add(key); seen.add(it.url);
    if (it.summary && norm(it.summary) === key) it.summary = "";
    items.push(it);
  }
});
items.sort((a, b) => b.date.localeCompare(a.date));
items = items.slice(0, MAX_TOTAL);

// Aynı olayı veren haberleri tek "hikâye" altında topla.
// İlk sıradaki haber kartta gösterilir: görseli ve özeti olanlar öne alınır.
const richness = it => (it.image ? 2 : 0) + (it.summary ? 1 : 0);
const stories = cluster(items).map((group, i) => {
  const members = [...group].sort((a, b) => richness(b) - richness(a) || b.date.localeCompare(a.date));
  const cats = members.map(m => m.category).filter(c => c !== "gundem");
  const category = cats.length ? cats.sort((a, b) => cats.filter(c => c === b).length - cats.filter(c => c === a).length)[0] : "gundem";
  return {
    id: i.toString(36),
    category,
    date: group.map(m => m.date).sort().at(-1),
    first: group.map(m => m.date).sort()[0],
    items: members.map(({ category: _c, ...rest }) => rest)
  };
}).sort((a, b) => b.date.localeCompare(a.date));

const [markets, xtrends, quakes, prevJson] = await Promise.all([getMarkets(), getXTrends(), getQuakes(), previousJson()]);
const bookWork = weeklyBooks({ previous: prevJson?.weeklyBookState }).catch(e => {
  console.warn("Kitap Gündemi:", e.message);
  return { state: prevJson?.weeklyBookState, card: null };
});
const prev = prevJson?.notified || null;     // eski sürümde durum yoksa ilk çalıştırma sayılır
const sum = await addGists({ stories, prevGists: prevJson?.gists, prevUsage: prevJson?.gistUsage, key: process.env.GEMINI_API_KEY });

// Özetler eklendikten sonra: başlıkları farklı yazılmış ama aynı olayı anlatan haberleri birleştir
const merged = mergeByGist(stories), joined = mergeSplit(stories);
if (joined) console.log(`İkiye bölünmüş olaydan birleştirilen: ${joined}.`);
if (merged || joined){ stories.sort((a, b) => b.date.localeCompare(a.date)); console.log(`Özete göre birleştirilen haber: ${merged}.`); }
const hlCache = await addHighlights({ stories, prev: prevJson?.hlCache, usage: sum.usage, key: process.env.GEMINI_API_KEY });
const originCache = await addOrigins({ stories, prev: prevJson?.originCache });
const checkCands = await factChecks({ stories });
// Başlık değişim geçmişi: aynı adreste başlık değişirse ilk ve son sürüm (noktalama ve büyük/küçük harf farkları sayılmaz)
const normT = t => (t || "").toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, "");
const titles = { ...(prevJson?.titles || {}) };
const nowIso = new Date().toISOString();
for (const s of stories) for (const i of s.items) {
  const h = titles[i.url];
  if (!h) titles[i.url] = { f: i.title, fa: nowIso, l: i.title, la: nowIso };
  else if (normT(h.l) !== normT(i.title)) { h.l = i.title; h.la = nowIso; }
  const h2 = titles[i.url];
  if (normT(h2.f) !== normT(h2.l) && normT(h2.l) === normT(i.title)) i.prev = { t: h2.f, at: h2.fa, ch: h2.la };
}
{ const live = new Set(stories.flatMap(s => s.items.map(i => i.url))); for (const u of Object.keys(titles)) if (!live.has(u)) delete titles[u]; }
// Sırada ne var? (resmî takvimden doğrulanmış tarihler)
const takvim = JSON.parse(await readFile(new URL("../data/takvim.json", import.meta.url), "utf8")).olaylar
  .filter(e => new Date(e.tarih + "T23:59:00+03:00") > new Date()).slice(0, 6);
const neutralCache = await addNeutralTitles({ stories, sources: config.sources, prev: prevJson?.neutralCache, usage: sum.usage, key: process.env.GEMINI_API_KEY });
const farkCache = await addContrasts({ stories, sources: config.sources, prevFark: prevJson?.farkCache, usage: sum.usage, key: process.env.GEMINI_API_KEY });
const rg = await resmiGazete({ prev: prevJson?.rg, key: process.env.GEMINI_API_KEY, usage: sum.usage, callGeminiRaw });
// Haberi Resmî Gazete’deki asıl metne bağla: düzenleme başlığındaki ayırt edici kelimelerin en az üçü haber başlığında geçmeli
if (rg?.items?.length) {
  const tk = t => new Set(t.toLocaleLowerCase("tr").replace(/['’‘`][\p{L}]+/gu, "").split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !/^(yönetmelik|değişiklik|yapılmasına|dair|hakkında|karar|kararı|ilişkin|esaslar|tebliğ|sayılı|cumhurbaşkanı)/.test(w)).map(w => w.slice(0, 5)));
  for (const it of rg.items) {
    const a = tk((it.sade || "") + " " + it.title);
    for (const s of stories) {
      if (Date.now() - new Date(s.date) > 48 * 3600e3) continue;
      const b = tk(s.items.map(i => i.title).join(" "));
      const hit = [...a].filter(w => b.has(w)).length;
      // Haberin kendisi Resmî Gazete’den söz etmeli; yalnızca kelime benzerliği yetmez
      const txt = s.items.map(i => i.title + " " + (i.gist || "")).join(" ");
      if (hit >= 3 && /resm[iî] gazete/i.test(txt) && !(s.primary || []).some(p => p.url === it.url)) (s.primary = s.primary || []).push({ t: "Resmî Gazete’deki asıl metin", url: it.url });
    }
  }
}

// Gündemdeki konular ve her konunun haberleri (konu sayfaları için)
const topics = trendingTopics(stories, { max: 10 });
const twords = t => t.toLocaleLowerCase("tr").replace(/['’‘`]/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const slugify = t => t.toLocaleLowerCase("tr").replace(/ç/g,"c").replace(/ğ/g,"g").replace(/ı/g,"i").replace(/ö/g,"o").replace(/ş/g,"s").replace(/ü/g,"u").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
for (const t of topics) {
  t.slug = slugify(t.label);
  // Önce gevşek eşleşmeyle konunun baskın kategorisini bul, sonra sıkı kurallarla haberleri seç
  const loose = stories.filter(s => matchTopic(t.label, s, {}));
  const cc = {}; loose.forEach(s => cc[s.category] = (cc[s.category] || 0) + 1);
  const dominantCat = Object.entries(cc).sort((a, b) => b[1] - a[1])[0]?.[0];
  const sensitive = SENSITIVE.test(t.label) || loose.filter(s => SENSITIVE.test(s.items.map(i => i.title).join(" "))).length >= loose.length / 2;
  t.sensitive = sensitive || undefined;
  t.storyIds = coherent(stories.filter(s => matchTopic(t.label, s, { dominantCat, sensitive })), t.label).map(s => s.id);
}
// Tutarlılık süzgecinden sonra tek habere inen konular konu sayılmaz
for (let i = topics.length - 1; i >= 0; i--) if (topics[i].storyIds.length < 2) topics.splice(i, 1);
// Aynı haberleri kapsayan konuları birleştir ("Cem Küçük" ve "Tahir Sarıkaya" gibi): öndeki kalır
for (let i = topics.length - 1; i > 0; i--) {
  const mine = new Set(topics[i].storyIds);
  if (!mine.size) { topics.splice(i, 1); continue; }
  const dup = topics.slice(0, i).some(t => t.storyIds.filter(id => mine.has(id)).length / mine.size >= 0.6);
  if (dup) topics.splice(i, 1);
}
const youtube = config.youtube ? await getYoutube({ channels: config.youtube, stories }) : null;
const sports = await getSports({ stories }).catch(e => ({ errors: [String(e)] }));
const gtrends = await googleTrends();
const wtop = await wikiTop({ prev: prevJson?.wtop });
const [spot, yttr] = await Promise.all([spotifyTR({ prev: prevJson?.spot }), youtubeTrendTR({ prev: prevJson?.yttr })]);
const game = { kelime: await dailyWord({ stories, prevGame: prevJson?.game?.kelime }), gunluk: await dailyGames({ stories, sources: config.sources, prev: prevJson?.game?.gunluk }) };
game.nyt = await dailyGames2({ prev: prevJson?.game?.nyt, date: game.gunluk.date, key: process.env.GEMINI_API_KEY, usage: sum.usage, callGeminiRaw, stories }).catch(e => { console.log("  ✗ NYT tarzı oyunlar → " + e.message); return prevJson?.game?.nyt || null; });
const topicSums = await addTopicSummaries({ topics, stories, sources: config.sources, prevTopicSums: prevJson?.topicSums, usage: sum.usage, key: process.env.GEMINI_API_KEY });
const cfg = config.notify || {};
const note = cfg.ntfyTopic
  ? await notify({ cfg, stories, quakes, sources: config.sources, prev, dryRun: !process.env.GITHUB_ACTIONS })
  : { state: null, sent: [], first: false };


await mkdir(new URL("../public/", import.meta.url), { recursive: true });
const soc = await socialPost({ stories, topics, sources: config.sources, prev: prevJson?.social, dry: !process.env.GITHUB_ACTIONS || !prevJson }).catch(e => ({ state: prevJson?.social || {}, sent: ["HATA " + e.message] }));
// Pazar bülteni (Harman Haftası): detay sayfaları ve günlük arşivden; pazar 07.00’den sonra günde bir kez
const intl = await collectIntl({ prev: prevJson?.intl, force: process.env.FORCE_INTL === "1" }).catch(e => { console.log("  ✗ dünya havuzu → " + e.message); return prevJson?.intl || { items: [] }; });
const bul = await weeklyBulletin({ prev: prevJson?.bulletins, archive: prevJson?.archive, detailPages: prevJson?.detailPages, intl, key: process.env.GEMINI_API_KEY, usage: sum.usage, callGeminiRaw, articleText, force: process.env.FORCE_BULLETIN === "1" });
const writtenDetailKeys = new Set();
const stat = await buildStatic({ stories, topics, sources: config.sources, prev: prevJson, rg, bulletins: bul.list, writtenDetailKeys }).catch(e => { console.log("  ✗ sabit sayfalar → " + e.message); return { topicPages: prevJson?.topicPages || {}, archive: prevJson?.archive || [], rgArchive: prevJson?.rgArchive || [], detailPages: prevJson?.detailPages || {}, count: 0 }; });
// Şehrim: MGM uyarıları ve yerel gazeteler; Rakamlarla Türkiye ve terimler sözlüğü
const [uyari, yerel] = await Promise.all([mgmWarnings(), localNews({ feeds: config.yerel, parser })]);
const gostergeler = JSON.parse(await readFile(new URL("../data/gostergeler.json", import.meta.url), "utf8")).gostergeler;
await writeFile(new URL("../public/terimler.json", import.meta.url), JSON.stringify(JSON.parse(await readFile(new URL("../data/terimler.json", import.meta.url), "utf8")).terimler));
await writeRakamlar({ gostergeler, markets, takvim }).catch(e => console.log("  ✗ rakamlar sayfası → " + e.message));
// Girişim yatırımları günlüğü (son 30 gün): başlıktan tutar ve tur
const usdTry = markets?.items?.find(m => /dolar/i.test(m.label))?.value;
const invLog = (prevJson?.invLog || []).filter(x => Date.now() - new Date(x.d) < 30 * 864e5);
{ const have = new Set(invLog.map(x => x.u));
  for (const st of stories) { if (st.category !== "girisim") continue; const i = st.items[0]; const inv = parseInvest(i.title, usdTry); if (!inv) continue; st.inv = inv; if (!have.has(i.url) && !/yatırım alacak|planlıyor|iddia/i.test(i.title)) { invLog.push({ t: i.title, u: i.url, s: i.source, d: i.date, ...inv }); have.add(i.url); } } }
// Girişim akışlarının 48 saatten eski haberleri akışa girmez; yatırım günlüğü için ayrıca 30 güne kadar taranır
{ const have = new Set(invLog.map(x => x.u));
  for (const f of config.feeds.filter(f => f.category === "girisim")) {
    try { const feed = await parser.parseURL(f.url);
      for (const it of feed.items || []) { const d = it.isoDate || it.pubDate; if (!d || Date.now() - new Date(d) > 30 * 864e5 || have.has(it.link)) continue;
        const t = (it.title || "").trim(); if (!INVEST.test(t) || /yatırım alacak|planlıyor|iddia/i.test(t)) continue; const inv = parseInvest(t, usdTry); if (!inv) continue;
        invLog.push({ t, u: it.link, s: f.source, d: new Date(d).toISOString(), ...inv }); have.add(it.link); } } catch {}
  } }
invLog.sort((a, b) => a.d.localeCompare(b.d));
// Aynı yatırımı iki yayın verdiyse bir kez say: aynı tutar, 3 gün içinde ve ortak bir özel ad
{ const caps = t => new Set((t.match(/[A-ZÇĞİÖŞÜ][\wçğıöşü]{2,}/g) || []).filter(w => !/^(Yapay|Yatırım|Ventures|Capital|Partners|Teknoloji|Türk|Girişim)/.test(w)));
  for (let i = invLog.length - 1; i >= 0; i--) { const a = invLog[i], ca = caps(a.t);
    const j = invLog.findIndex((b, k) => k < i && b.amt === a.amt && Math.abs(new Date(b.d) - new Date(a.d)) < 3 * 864e5 && [...caps(b.t)].some(w => ca.has(w)));
    if (j >= 0) { invLog[j].alt = invLog[j].alt || []; if (a.s !== invLog[j].s) invLog[j].alt.push({ s: a.s, u: a.u }); invLog.splice(i, 1); } } }
invLog.sort((a, b) => b.d.localeCompare(a.d));
// Okuyucuya giden veri: yalnızca sitenin kullandığı alanlar; özet kısaltılır (Özü varsa RSS özeti gönderilmez)
await writeBulletins({ list: bul.list, sources: config.sources, writtenDetailKeys }).catch(e => console.log("  ✗ bülten sayfaları → " + e.message));
// Yeni sayı çıktıysa bildirim abonelerine haber ver
if (bul.made && cfg.ntfyTopic) await fetch("https://ntfy.sh/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: cfg.ntfyTopic, title: "📬 Harman Haftası " + bul.made.n + " çıktı", message: bul.made.satir.slice(0, 3).join("\n"), click: "https://harmanhaber.app/bulten/" + bul.made.n + "/", tags: ["newspaper"] }) }).catch(() => {});
const slim = stories.map(s => ({ ...s, items: s.items.map(i => { const o = { ...i }; if (o.gist) delete o.summary; else if (o.summary && o.summary.length > 240) o.summary = o.summary.slice(0, 237).replace(/\s+\S*$/, "") + "…"; return o; }) }));
const books = await bookWork;
const updatedAt = new Date().toISOString();
const client = { version: 4, leanInfo: config.leanInfo || null, updatedAt, sources: config.sources, books: books.card, markets, topics, xtrends, quakes,
  notify: cfg.ntfyTopic ? { topic: cfg.ntfyTopic, minSources: cfg.minSources, minQuake: cfg.minQuake, reportTopic: cfg.reportTopic || null } : null,
  game, youtube, sports, gtrends, wtop, spot, yttr, rg: rg ? { ...rg, items: rg.items } : null, takvim, checkCands,
  uyari, yerel, gostergeler,
  bulten: bul.list[0] ? { n: bul.list[0].n, date: bul.list[0].date, satir: bul.list[0].satir } : null, invLog: invLog.slice(0, 80), stories: slim, errors };
await writeFile(new URL("../public/news.json", import.meta.url), JSON.stringify(client));
// İlk ekran: en yeni 40 hikâye ve temel alanlar (tam veri arkadan gelir)
const headStories = slim.slice(0, 40);
await writeFile(new URL("../public/head.json", import.meta.url), JSON.stringify({ version: 4, partial: true, leanInfo: client.leanInfo, updatedAt, sources: config.sources, books: books.card, markets, topics: topics.map(t => ({ ...t, storyIds: t.storyIds.filter(id => headStories.some(s => s.id === id)) })), xtrends, quakes, stories: headStories }));
// Sunucunun bir sonraki tur için hatırladıkları (okuyucu bu dosyayı indirmez)
await writeFile(new URL("../public/state.json", import.meta.url),
  JSON.stringify({ updatedAt, weeklyBookState: books.state, notified: note.state, gists: sum.gists, gistUsage: sum.usage, topicSums, game, wtop, rg, topicPages: stat.topicPages, archive: stat.archive, rgArchive: stat.rgArchive, detailPages: stat.detailPages, social: soc.state, farkCache, neutralCache, originCache, titles, hlCache, bulletins: { list: bul.list }, intl, invLog, spot, yttr }));

const multi = stories.filter(s => s.items.length > 1).length;
console.log(`${items.length} haber, ${stories.length} hikâye (${multi} tanesi birden çok kaynaktan), piyasa: ${markets.source || "yok"}, ${topics.length} gündem konusu, X gündeminde ${xtrends.items.length} başlık; ${errors.length} akış hata verdi.`);
errors.forEach(e => console.log("  ✗", e.url, "→", e.error));
if (markets.error) console.log("  ✗ piyasa →", markets.error);
if (xtrends.error) console.log("  ✗ X gündemi →", xtrends.error);
console.log(`Özet: bu turda ${sum.made} yeni, bekleyen ${sum.pending}, bugün ${sum.usage.requests} istek${sum.usage.model ? " (" + sum.usage.model + ")" : ""}${process.env.GEMINI_API_KEY ? "" : " — GEMINI_API_KEY yok"}.`);
if (soc.sent.length) console.log("Sosyal medya: " + soc.sent.join(", "));
console.log(`Fark özeti: ${stories.filter(s => s.fark).length} olay. Resmî Gazete: ${rg ? rg.date + ", " + rg.items.length + " madde" + (rg.done ? ", özetlendi" : ", özet bekliyor") : "alınamadı"}.`);
console.log(`Sabit sayfalar: ${stat.count} sayfa (konu ve günlük gündem), site haritası ve RSS.`);
console.log(`İnternet gündemi: Google ${gtrends?.items?.length || 0} arama, Vikipedi ${wtop?.items?.length || 0} madde (${wtop?.date || "-"}).`);
console.log(`Spor: ${sports.standings?.length || 0} takım, ${sports.matches?.length || 0} lig maçı, ${sports.europe?.length || 0} Avrupa maçı${sports.errors?.length ? "; hatalar: " + sports.errors.join(", ") : ""}.`);
if (youtube) console.log(`YouTube: ${youtube.items.length} video, ${youtube.items.filter(v => v.story).length} tanesi haberlerle eşleşti${youtube.errors.length ? "; hatalar: " + youtube.errors.join(", ") : ""}.`);
console.log(`Depremler: ${quakes.items.length}${quakes.error ? " (hata: " + quakes.error + ")" : ""}. Bildirim: ${note.first ? "ilk çalıştırma, yalnızca işaretlendi" : note.sent.length ? note.sent.join(" | ") : "yok"}`);

// Açık kalan bağlantılar yüzünden işlem asılı kalmasın
process.exit(0);
