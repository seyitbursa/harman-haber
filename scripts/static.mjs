// Arama motorları ve paylaşım için sabit sayfalar: konu sayfaları, günlük gündem arşivi, site haritası, RSS, robots.txt.
// Uygulama tek sayfa ve "#" adresleriyle çalıştığı için Google içeriği göremiyor; bu sayfalar o boşluğu kapatır.
import { writeFile, mkdir, readFile } from "node:fs/promises";

const SITE = "https://harmanhaber.app";
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const trDate = d => new Date(d + "T12:00:00+03:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
const todayTR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
const ORG = { "@type": "Organization", "@id": SITE + "/#org", name: "Harman Haber", url: SITE + "/", logo: SITE + "/icons/icon-512.png" };
// IndexNow doğrulama anahtarı: gizli değildir, public/ altındaki aynı adlı dosyayla eşleşmelidir
const INDEXNOW_KEY = "0839e7f8e2d76499697f882525241dac";
const GL = { hukumet: "Hükümete yakın", bagimsiz: "Bağımsız", muhalefet: "Muhalefete yakın" };

async function page({ path, title, desc, body, jsonld, appLink, image = SITE + "/icons/og.png", comparison = false, crumbs = [] }) {
  const logo = await readFile(new URL("./logo-inline.svg", import.meta.url), "utf8");
  const url = SITE + path;
  // Yapısal veri: yayıncı ve dil her sayfada; kırıntı yolu varsa BreadcrumbList. "<" kaçırılır ki başlıktaki </script> sayfayı bozmasın
  const trail = [["Harman Haber", "/"], ...crumbs, [title.replace(/ \| Harman Haber$/, ""), path]];
  const ld = [{ inLanguage: "tr", publisher: ORG, ...jsonld }, ...(crumbs.length ? [{ "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + p })) }] : [])];
  const nav = crumbs.length ? `<nav class="muted" aria-label="Sayfa yolu"><a href="/">Harman Haber</a>${crumbs.map(([n, p]) => ` › <a href="${p}">${esc(n)}</a>`).join("")}</nav>` : "";
  const html = `<!DOCTYPE html>
<html lang="tr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:locale" content="tr_TR"><meta property="og:site_name" content="Harman Haber">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="Harman Haber" href="/rss.xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<script>try{var t=JSON.parse(localStorage.getItem("gk-tema"))}catch(e){}document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"</script>
<style>
:root{--paper:#F4F6F9;--surface:#fff;--ink:#14213D;--ink-2:#4F5A70;--ink-3:#737D92;--line:#E2E6ED;--accent:#2350E6;--g-hukumet:#6D28D9;--g-bagimsiz:#64748B;--g-muhalefet:#0F766E}
:root[data-theme="dark"]{--paper:#0E1424;--surface:#161E31;--ink:#E9EDF5;--ink-2:#B4BDCE;--ink-3:#8C96AA;--line:#28324B;--accent:#8AA4FF;color-scheme:dark} :root[data-theme="dark"] .cta{color:#0E1424}
@media (prefers-color-scheme:dark){:root:not([data-theme]){--paper:#0E1424;--surface:#161E31;--ink:#E9EDF5;--ink-2:#B4BDCE;--ink-3:#8C96AA;--line:#28324B;--accent:#8AA4FF}}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
.w{max-width:760px;margin:0 auto;padding:16px}
header{background:var(--surface);border-bottom:1px solid var(--line)} header .w{display:flex;align-items:center;justify-content:space-between;padding-top:12px;padding-bottom:12px}
.logo{height:28px;width:auto;display:block} .lg-i{fill:var(--ink)} .lg-a{fill:var(--accent)}
a{color:inherit} .cta{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;font-weight:700;border-radius:10px;padding:10px 16px}
h1{font-size:clamp(28px,6vw,40px);line-height:1.1;margin:18px 0 8px;letter-spacing:-.02em}
h2{font-size:20px;margin:26px 0 8px}
.card{background:var(--surface);border-radius:14px;padding:14px 16px;box-shadow:0 1px 0 var(--line);margin:10px 0}
.sum{font-size:17px} .sum b{color:var(--accent)}
.muted{color:var(--ink-3);font-size:14px}
ul.l{list-style:none;margin:0;padding:0} ul.l li{padding:9px 0;border-top:1px solid var(--line)} ul.l li:first-child{border-top:0}
ul.l a{text-decoration:none;font-weight:600} ul.l a:hover{color:var(--accent)} ul.l small{display:block;color:var(--ink-3);font-size:13px}
.tag{display:inline-block;font-size:12px;font-weight:700;border-radius:6px;padding:1px 7px;color:#fff;margin-right:6px}
.hukumet{background:var(--g-hukumet)} .bagimsiz{background:var(--g-bagimsiz)} .muhalefet{background:var(--g-muhalefet)}
footer{color:var(--ink-3);font-size:13px;padding:30px 0}
</style></head><body>
<header><div class="w"><a href="/" aria-label="Harman Haber ana sayfa">${logo}</a><a class="cta" href="${esc(appLink || "/")}">Canlı gündemi aç</a></div></header>
<main class="w">${nav}${body}</main>
${comparison ? '<script src="/karsilastir/pilot.js"></script>' : ""}
<footer class="w"><p><b>Harman Haber</b>: haberin özü, her kaynaktan. 40’a yakın Türk haber kaynağını tek yerde toplar, bir olayı kimin nasıl verdiğini yan yana gösterir.</p>
<p><a href="/">Ana sayfa</a> · <a href="/hakkimizda/">Hakkımızda</a> · <a href="/haber/">Haber karşılaştırmaları</a> · <a href="/konu/">Gündem konuları</a> · <a href="/bulten/">Harman Haftası</a> · <a href="/gundem/">Gündem arşivi</a> · <a href="/resmi-gazete/">Resmî Gazete özeti</a> · <a href="/karsilastir/">Bir olay, iki manşet</a> · <a href="/rss.xml">RSS</a></p></footer>
<script>if (!navigator.webdriver) { const b = document.createElement("script"); b.defer = true; b.src = "https://static.cloudflareinsights.com/beacon.min.js"; b.setAttribute("data-cf-beacon", '{"token": "3eae1e480b86457fa28243ab3d96bec2"}'); document.body.appendChild(b); }</script>
</body></html>`;
  const dir = new URL("../public" + path, import.meta.url);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL("index.html", dir), html);
}

async function writeAbout(sources) {
  const path = "/hakkimizda/";
  const title = "Harman Haber nedir?";
  const desc = "Harman Haber, Türkiye gündemindeki haberleri farklı yayınların başlıkları ve orijinal bağlantılarıyla yan yana gösterir.";
  await page({ path, title: title + " | Harman Haber", desc,
    body: `<h1>${title}</h1><p>${desc}</p>
<h2>Haberler nasıl karşılaştırılıyor?</h2><p>Aynı olay hakkında farklı kaynakların yayımladığı başlıklar birlikte gösterilir. Kısa özetler otomatik hazırlanır ve hata içerebilir; ayrıntıları doğrulamak için ilgili yayıncının haberi açılabilir.</p>
<p>Akışlar yaklaşık 15 dakikada bir yenilenir. Harman Haber haber metinlerini yeniden yayımlamaz; başlık ve kısa özet gösterir, haberin tamamı için yayıncıya bağlantı verir.</p>
<h2>Kaynak etiketleri neye dayanıyor?</h2><p>“Hükümete yakın”, “bağımsız” ve “muhalefete yakın” etiketleri Reuters Enstitüsü Dijital Haber Raporu ile Medya Sahipliği İzleme (MOM) değerlendirmelerine dayanır. Bir haberin nasıl yazıldığını değil, onu hangi kesimden kaynakların verdiğini gösterir.</p>
<h2>Hangi kaynaklar izleniyor?</h2>${[...Object.entries(GL), [null, "Etiketsiz"]].map(([g, ad]) => [ad, Object.values(sources).filter(x => (x.lean || null) === g).map(x => x.name)]).filter(([, l]) => l.length).map(([ad, l]) => `<p><b>${ad}:</b> ${l.map(esc).join(", ")}</p>`).join("")}
<h2>Nereden başlamalı?</h2><ul class="l">
<li><a href="/haber/">Haber karşılaştırmaları</a><small>En az üç kaynağın verdiği olaylar, bütün başlıklarıyla.</small></li>
<li><a href="/konu/">Gündem konuları</a><small>Konu konu özetler ve haberler.</small></li>
<li><a href="/gundem/">Gündem arşivi</a><small>Gün gün Türkiye gündemi ve kaynaklar.</small></li>
<li><a href="/karsilastir/">Bir olay, iki manşet</a><small>Aynı olay için iki yayıncının özgün başlıkları.</small></li>
<li><a href="/rakamlar/">Rakamlarla Türkiye</a><small>Enflasyon, işsizlik ve diğer göstergeler, resmî kaynaklarıyla.</small></li>
<li><a href="/rss.xml">RSS akışı</a><small>Yeni içerikleri bir RSS okuyucusunda takip et.</small></li>
</ul>`,
    jsonld: { "@context": "https://schema.org", "@type": "AboutPage", name: title, description: desc, url: SITE + path, inLanguage: "tr" } });
}

function itemList(items, sources, noTag) {
  return `<ul class="l">${items.map(i => {
    const s = sources[i.s] || { name: i.s }; const lean = s.lean && !noTag ? `<span class="tag ${s.lean}">${GL[s.lean]}</span>` : "";
    return `<li><a href="${esc(i.u)}" rel="nofollow noopener" target="_blank">${esc(i.t)}</a><small>${lean}${esc(s.name)}${i.g ? " · Özü: " + esc(i.g) : ""}</small></li>`;
  }).join("")}</ul>`;
}

export async function buildStatic({ stories, topics, sources, prev, rg, bulletins = [], writtenDetailKeys = new Set() }) {
  const today = todayTR();
  await writeAbout(sources);
  const editions = JSON.parse(await readFile(new URL("../data/comparisons.json", import.meta.url), "utf8"))
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
  const comparisonPath = e => "/karsilastir/" + e.slug + "/";
  const editionList = (list, channel) => `<ul class="l">${list.map(e => `<li><a href="${comparisonPath(e)}?utm_source=${channel}">${esc(e.title)}</a><small>${trDate(e.day)}</small></li>`).join("")}</ul>`;
  const bySourceUrl = new Map();
  const sourceKey = raw => {
    try {
      const u = new URL(raw);
      u.hash = "";
      for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
      return u.href;
    } catch { return raw; }
  };
  for (const e of editions) {
    if (!/^[a-z0-9-]+$/.test(e.slug) || e.headlines.length !== 2) throw new Error("Geçersiz karşılaştırma: " + e.slug);
    const path = comparisonPath(e);
    for (const h of e.headlines) if (!bySourceUrl.has(sourceKey(h.url))) bySourceUrl.set(sourceKey(h.url), e);
    const desc = e.headlines.map(h => h.name + ": " + h.title).join(" · ");
    await page({ path, title: e.title + " | Harman Haber", desc, comparison: true,
      image: e.image ? SITE + path + e.image : undefined,
      body: `<p><a href="/karsilastir/">Bir olay, iki manşet</a></p><h1>${esc(e.title)}</h1><p class="muted">${trDate(e.day)}</p>${e.headlines.map(h => `<article class="card"><b>${esc(h.name)}</b><h2>${esc(h.title)}</h2><a href="${esc(h.url)}" rel="nofollow noopener">Haberi yayıncıda oku ↗</a></article>`).join("")}`,
      jsonld: { "@context":"https://schema.org", "@type":"WebPage", name:e.title, url:SITE + path, datePublished:e.published } });
  }
  for (const story of stories) {
    const edition = story.items.map(i => bySourceUrl.get(sourceKey(i.url))).find(Boolean);
    if (edition) story.comparison = { path: comparisonPath(edition), label: edition.title };
  }
  await page({ path:"/karsilastir/", title:"Bir olay, iki manşet | Harman Haber", desc:"Aynı olay için iki yayının özgün başlıkları.",
    body:`<h1>Bir olay, iki manşet</h1><div class="card">${editionList(editions, "arsiv")}</div>`,
    jsonld:{ "@context":"https://schema.org", "@type":"CollectionPage", name:"Bir olay, iki manşet", url:SITE + "/karsilastir/" } });
  const byId = Object.fromEntries(stories.map(s => [s.id, s]));
  const pick = s => ({ t: s.items[0].title, u: s.items[0].url, s: s.items[0].source, g: s.items[0].gist || null, n: s.items.length });

  // Değişiklik zamanı: yalnız içerik gerçekten değiştiğinde yenilenir (site haritasındaki lastmod ve IndexNow bunu kullanır)
  const now = new Date().toISOString(), changed = [];
  const sig = p => JSON.stringify([p.title || p.t, p.summary || p.g, p.hl, p.items.map(i => i.u + i.t).sort()]);
  const stamp = (cur, old, path) => {
    if (old && sig(old) === sig(cur)) cur.mod = old.mod || old.at;
    else { cur.mod = now; changed.push(SITE + path); }
  };

  // Konu sayfaları: 14 gün saklanır, böylece paylaşılan bağlantılar hemen ölmez
  const topicPages = Object.fromEntries(Object.entries(prev?.topicPages || {}).filter(([, v]) => Date.now() - new Date(v.at) < 14 * 864e5));
  for (const t of topics) {
    if (!t.slug || !t.storyIds?.length) continue;
    const list = t.storyIds.map(id => byId[id]).filter(Boolean).flatMap(s => s.items.map(i => ({ t: i.title, u: i.url, s: i.source, g: i.gist || null }))).slice(0, 40);
    const old = topicPages[t.slug];
    topicPages[t.slug] = { title: t.title || t.label, summary: t.summary || null, items: list, at: new Date().toISOString(), first: old?.first || now };
    stamp(topicPages[t.slug], old, `/konu/${t.slug}/`);
  }
  Object.entries(topicPages).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(250).forEach(([k]) => delete topicPages[k]);
  // Haber detay sayfaları: 3+ kaynaklı olaylar, 7 gün saklanır (adres uygulamadaki #h-<olay> ile aynı anahtarı kullanır)
  const urlKey = u => { let h = 5381; for (const c of u) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const detailPages = Object.fromEntries(Object.entries(prev?.detailPages || {}).filter(([, v]) => Date.now() - new Date(v.at) < 7 * 864e5));
  // Aynı olayın eski kayıtlarını birleştir (olayın ilk haberi değiştikçe yeni anahtar oluşmasın): ortak haber adresi olanlardan en yenisi kalır
  { const byUrl = new Map(); const order = Object.entries(detailPages).sort((a, b) => b[1].at.localeCompare(a[1].at));
    for (const [k, d] of order) { const dup = d.items.some(i => byUrl.has(i.u)); if (dup) { delete detailPages[k]; continue; } d.items.forEach(i => byUrl.set(i.u, k)); } }
  const urlToKey = new Map(); Object.entries(detailPages).forEach(([k, d]) => d.items.forEach(i => urlToKey.set(i.u, k)));
  for (const st of stories) {
    const srcs = [...new Set(st.items.map(i => i.source))];
    if (srcs.length < 3) continue;
    // Olay daha önce bir sayfa aldıysa aynı adresi kullan (paylaşılan bağlantılar bozulmasın)
    const k = st.items.map(i => urlToKey.get(i.url)).find(Boolean) || urlKey(st.items[0].url), seen = new Set();
    st.pk = k;
    const old = detailPages[k];
    detailPages[k] = { t: (st.neutral || st.items[0].title).replace(/\.$/, ""), g: st.items[0].gist || null, hl: st.hl || [], img: st.items[0].image || null, first: st.first || st.date, at: st.date, cat: st.category,
      origin: st.origin || null, items: st.items.filter(i => !seen.has(i.source) && seen.add(i.source)).map(i => ({ t: i.title, u: i.url, s: i.source, d: i.date })) };
    stamp(detailPages[k], old, `/haber/${k}/`);
  }
  // En fazla 600 sayfa (en yeniler)
  Object.entries(detailPages).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(600).forEach(([k]) => delete detailPages[k]);
  const keyOf = new Map(); Object.entries(detailPages).forEach(([k, d]) => d.items.forEach(i => keyOf.set(i.u, k)));
  // Bir haber sayfasının geçtiği konular ve konunun haber sayfaları: sayfalar birbirine bağlanır, tarayıcılar yalnız site haritasına muhtaç kalmaz
  const keysOfTopic = Object.fromEntries(Object.entries(topicPages).map(([slug, p]) => [slug, [...new Set(p.items.map(i => keyOf.get(i.u)).filter(Boolean))]]));
  const topicsOfKey = {};
  for (const [slug, keys] of Object.entries(keysOfTopic)) for (const k of keys) (topicsOfKey[k] ||= []).push(slug);
  const detailList = keys => `<ul class="l">${keys.map(k => `<li><a href="/haber/${k}/">${esc(detailPages[k].t)}</a><small>${detailPages[k].items.length} kaynak${detailPages[k].g ? " · " + esc(detailPages[k].g) : ""}</small></li>`).join("")}</ul>`;

  for (const [slug, p] of Object.entries(topicPages)) {
    const groups = ["hukumet", "bagimsiz", "muhalefet"].map(g => [g, p.items.filter(i => sources[i.s]?.lean === g)]);
    const desc = p.summary || `${p.title}: ${p.items.length} haber, ${new Set(p.items.map(i => i.s)).size} kaynak. Kim nasıl verdi, yan yana.`;
    const body = `<p class="muted">Konu · ${new Date(p.at).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" })} itibarıyla</p>
<h1>${esc(p.title)}</h1>
${p.summary ? `<div class="card sum"><b>Özet:</b> ${esc(p.summary)}<div class="muted">Başlıklardan yapay zekâyla çıkarılmıştır; hata içerebilir.</div></div>` : ""}
<h2>Kim nasıl verdi?</h2>
${groups.filter(([, l]) => l.length).map(([g, l]) => `<div class="card"><b>${GL[g]}</b>${itemList(l.slice(0, 6), sources, true)}</div>`).join("")}
${keysOfTopic[slug].length ? `<h2>Kaynak karşılaştırmaları</h2><div class="card">${detailList(keysOfTopic[slug].slice(0, 12))}</div>` : ""}
<h2>Tüm haberler</h2><div class="card">${itemList(p.items, sources)}</div>
<p><a class="cta" href="/#konu-${esc(slug)}">Bu konuyu Harman Haber’de canlı takip et</a></p>`;
    await page({ path: `/konu/${slug}/`, title: `${p.title}: son gelişmeler ve kaynaklar | Harman Haber`, desc, body, appLink: `/#konu-${slug}`, crumbs: [["Gündem konuları", "/konu/"]],
      jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: p.title, description: desc, url: `${SITE}/konu/${slug}/`, dateModified: p.mod || p.at, datePublished: p.first,
        isPartOf: { "@type": "WebSite", name: "Harman Haber", url: SITE },
        mainEntity: { "@type": "ItemList", itemListElement: p.items.slice(0, 20).map((i, k) => ({ "@type": "ListItem", position: k + 1, url: i.u, name: i.t })) } } });
  }

  // Günlük gündem: bugünün en çok kaynağın verdiği olayları; 30 gün arşiv
  const archive = (prev?.archive || []).filter(a => a.date !== today && Date.now() - new Date(a.date) < 31 * 864e5);
  const since = Date.now() - 24 * 3600e3;
  const top = stories.filter(s => new Date(s.date).getTime() >= since).sort((a, b) => b.items.length - a.items.length || b.date.localeCompare(a.date)).slice(0, 15).map(pick);
  archive.unshift({ date: today, top, topics: topics.filter(t => t.slug).map(t => ({ slug: t.slug, title: t.title || t.label, summary: t.summary || null })) });
  for (const a of archive) {
    const title = `${trDate(a.date)} gündemi: günün en çok konuşulan haberleri | Harman Haber`;
    const desc = `${trDate(a.date)} gündeminde en çok kaynağın verdiği haberler: ${a.top.slice(0, 3).map(x => x.t).join("; ")}.`;
    const body = `<p class="muted">Günlük gündem</p><h1>${trDate(a.date)} gündemi</h1>
${a.topics.length ? `<h2>Günün konuları</h2>${a.topics.map(t => `<div class="card">${Object.hasOwn(topicPages, t.slug) ? `<a href="/konu/${esc(t.slug)}/"><b>${esc(t.title)}</b></a>` : `<b>${esc(t.title)}</b>`}${t.summary ? `<p>${esc(t.summary)}</p>` : ""}</div>`).join("")}` : ""}
${editions.some(e => e.day === a.date) ? "<h2>Bir olay, iki manşet</h2>" + editionList(editions.filter(e => e.day === a.date), "arsiv") : ""}
<h2>En çok kaynağın verdiği haberler</h2><div class="card"><ul class="l">${a.top.map(x => `<li><a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.t)}</a><small>${x.n} kaynak verdi · ${esc(sources[x.s]?.name || x.s)}${x.g ? " · Özü: " + esc(x.g) : ""}${keyOf.has(x.u) ? ` · <a href="/haber/${keyOf.get(x.u)}/">Kim nasıl verdi?</a>` : ""}</small></li>`).join("")}</ul></div>
<p><a class="cta" href="/">Canlı gündemi aç</a></p>`;
    await page({ path: `/gundem/${a.date}/`, title, desc, body, crumbs: [["Gündem arşivi", "/gundem/"]],
      jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: `${trDate(a.date)} gündemi`, description: desc, url: `${SITE}/gundem/${a.date}/`, datePublished: a.date } });
  }
  await page({ path: "/gundem/", title: "Gündem arşivi | Harman Haber", desc: "Son 30 günün gündemi: her gün en çok kaynağın verdiği haberler ve günün konuları.",
    body: `<h1>Gündem arşivi</h1><a href="/karsilastir/">Bir olay, iki manşet arşivi</a><div class="card"><ul class="l">${archive.map(a => `<li><a href="/gundem/${a.date}/">${trDate(a.date)}</a><small>${esc(a.top.slice(0, 2).map(x => x.t).join(" · "))}</small></li>`).join("")}</ul></div>`,
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: "Gündem arşivi", url: `${SITE}/gundem/` } });

  const byCat = {}, detailOrder = Object.keys(detailPages).sort((a, b) => detailPages[b].at.localeCompare(detailPages[a].at));
  for (const k of detailOrder) { const l = byCat[detailPages[k].cat] ||= []; if (l.length < 8) l.push(k); }
  for (const [k, d] of Object.entries(detailPages)) {
    const groups = ["hukumet", "bagimsiz", "muhalefet"].map(g => [g, d.items.filter(i => sources[i.s]?.lean === g)]).filter(([, l]) => l.length);
    // Önce aynı konudaki, sonra aynı kategorideki en yeni olaylar
    const near = [...new Set([...(topicsOfKey[k] || []).flatMap(x => keysOfTopic[x]), ...(byCat[d.cat] || [])])].filter(x => x !== k).slice(0, 6);
    const un = d.items.filter(i => !sources[i.s]?.lean);
    const desc = d.g || (d.t + ": " + d.items.length + " kaynağın başlıkları yan yana.");
    const when = new Date(d.at).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" });
    const body = `<p class="muted">${d.items.length} kaynak verdi · ${esc(when)}</p>
<h1>${esc(d.t)}</h1>
${d.g ? `<div class="card sum"><b>Özü:</b> ${esc(d.g)}</div>` : ""}
${d.hl.length ? `<div class="card"><b>Öne çıkanlar</b><ul>${d.hl.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="muted">Haber metninden yapay zekâyla çıkarılmıştır; ayrıntılar için haberin tamamını kaynağında okuyun.</p></div>` : ""}
${d.origin ? `<p class="muted">${d.items.length} yayın · ${d.origin.n} tanesi ${esc(d.origin.ag)} imzası taşıyor</p>` : ""}
<p><a class="cta" href="/#h-${k}">Harman Haber’de karşılaştır</a></p>
<h2>Kim nasıl verdi?</h2>
${groups.map(([g, l]) => `<div class="card"><b>${GL[g]}</b>${itemList(l.map(i => ({ t: i.t, u: i.u, s: i.s })), sources, true)}</div>`).join("")}
${un.length ? `<div class="card"><b>Sınıflandırma dışı</b>${itemList(un.map(i => ({ t: i.t, u: i.u, s: i.s })), sources, true)}</div>` : ""}
${topicsOfKey[k] ? `<h2>Bu haberin geçtiği konular</h2><div class="card"><ul class="l">${topicsOfKey[k].slice(0, 5).map(x => `<li><a href="/konu/${esc(x)}/">${esc(topicPages[x].title)}</a></li>`).join("")}</ul></div>` : ""}
${near.length ? `<h2>İlgili karşılaştırmalar</h2><div class="card">${detailList(near)}</div>` : ""}`;
    await page({ path: `/haber/${k}/`, title: `${d.t} | ${d.items.length} kaynak karşılaştırması | Harman Haber`, desc, body, appLink: `/#h-${k}`, crumbs: [["Haber karşılaştırmaları", "/haber/"]],
      jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: d.t, description: desc, url: `${SITE}/haber/${k}/`, datePublished: d.first, dateModified: d.mod || d.at,
        isPartOf: { "@type": "WebSite", name: "Harman Haber", url: SITE }, ...(d.img ? { image: d.img } : {}),
        mainEntity: { "@type": "ItemList", itemListElement: d.items.map((i, n) => ({ "@type": "ListItem", position: n + 1, url: i.u, name: i.t })) } } });
    writtenDetailKeys.add(k);
  }

  // Dizin sayfaları: bütün haber ve konu sayfalarına taranabilir bağlantı
  const dayOf = x => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(x));
  const days = [...new Set(detailOrder.map(k => dayOf(detailPages[k].at)))];
  const hub = async (path, name, desc, body) => page({ path, title: name + " | Harman Haber", desc, body: `<h1>${name}</h1><p>${desc}</p>${body}`,
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name, description: desc, url: SITE + path } });
  await hub("/haber/", "Haber karşılaştırmaları", "Son günlerde en az üç kaynağın verdiği olaylar: hangi yayın nasıl duyurdu, yan yana.",
    days.map(x => `<h2>${trDate(x)}</h2><div class="card"><ul class="l">${detailOrder.filter(k => dayOf(detailPages[k].at) === x).map(k => `<li><a href="/haber/${k}/">${esc(detailPages[k].t)}</a><small>${detailPages[k].items.length} kaynak</small></li>`).join("")}</ul></div>`).join(""));
  const topicOrder = Object.entries(topicPages).sort((a, b) => b[1].at.localeCompare(a[1].at));
  await hub("/konu/", "Gündem konuları", "Türkiye gündeminde öne çıkan konular: kısa özet, kaynakların başlıkları ve bütün haberler.",
    `<div class="card"><ul class="l">${topicOrder.map(([slug, p]) => `<li><a href="/konu/${esc(slug)}/">${esc(p.title)}</a><small>${p.items.length} haber${p.summary ? " · " + esc(p.summary) : ""}</small></li>`).join("")}</ul></div>`);

  // Ana sayfanın betiksiz hâli: build.mjs bunu index.html'deki iskeletin yerine koyar; uygulama açılınca kendi akışını çizer.
  // Betik çalıştırmayan tarayıcılar (çoğu yapay zekâ ajanı) böylece boş sayfa yerine gündemi görür.
  const homeKeys = detailOrder.slice(0, 20);
  if (homeKeys.length) await writeFile(new URL("../on-yukleme.html", import.meta.url),
    homeKeys.map(k => { const d = detailPages[k]; return `<div class="row noimg"><div class="meta">${d.items.length} kaynak verdi</div><h4><a href="/haber/${k}/">${esc(d.t)}</a></h4>${d.g ? `<p>${esc(d.g)}</p>` : ""}</div>`; }).join("\n"));
  // IndexNow: yayından sonra yalnız bu turda değişen adresler bildirilir (.github/workflows/update.yml)
  if (prev && changed.length) await writeFile(new URL("../indexnow.json", import.meta.url), JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: changed.filter(u => { const [, , , kind, id] = u.split("/"); return kind === "konu" ? topicPages[id] : detailPages[id]; }) }));

  // Resmî Gazete: günün sayısı ve 30 günlük arşiv (sade özetlerle)
  const rgArchive = (prev?.rgArchive || []).filter(x => x.date !== rg?.date && Date.now() - new Date(x.date) < 31 * 864e5);
  if (rg?.items?.length) rgArchive.unshift({ date: rg.date, pdf: rg.pdf, items: rg.items.map(i => ({ sec: i.sec, title: i.title, url: i.url, sade: i.sade || null, ozet: i.ozet || null, etki: i.etki || null, onem: i.onem || 1 })) });
  rgArchive.sort((a, b) => b.date.localeCompare(a.date));
  const rgBody = x => `<p class="muted">Resmî Gazete</p><h1>${trDate(x.date)} Resmî Gazete özeti</h1>
<div class="card">${x.pdf ? `<a href="${esc(x.pdf)}" rel="noopener" target="_blank">Resmî metin (PDF)</a> · ` : ""}<span class="muted">Sade özetler yapay zekâyla çıkarılır, hukuki tavsiye değildir; bağlayıcı olan resmî metindir.</span></div>
${[...x.items].sort((a, b) => b.onem - a.onem).map(i => `<div class="card"><h2 style="margin:0 0 6px">${esc(i.sade || i.title)}</h2>${i.ozet ? `<p>${esc(i.ozet)}</p>` : ""}${i.etki ? `<p><b>Kimi etkiler:</b> ${esc(i.etki)}</p>` : ""}<p class="muted">${esc(i.title)} · <a href="${esc(i.url)}" rel="noopener" target="_blank">Resmî metin</a></p></div>`).join("")}
${rgArchive.length > 1 ? `<h2>Önceki sayılar</h2><div class="card"><ul class="l">${rgArchive.filter(y => y.date !== x.date).slice(0, 10).map(y => `<li><a href="/resmi-gazete/${y.date}/">${trDate(y.date)}</a><small>${esc(y.items.slice(0, 2).map(i => i.sade || i.title).join(" · "))}</small></li>`).join("")}</ul></div>` : ""}
<p><a class="cta" href="/#resmigazete">Harman Haber’de aç</a></p>`;
  for (const x of rgArchive) {
    const desc = `${trDate(x.date)} Resmî Gazete’de neler var? ${x.items.slice(0, 3).map(i => i.sade || i.title).join("; ")}.`;
    await page({ path: `/resmi-gazete/${x.date}/`, crumbs: [["Resmî Gazete özeti", "/resmi-gazete/"]], title: `${trDate(x.date)} Resmî Gazete özeti: bugün neler değişti? | Harman Haber`, desc, body: rgBody(x), appLink: "/#resmigazete",
      jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: `${trDate(x.date)} Resmî Gazete özeti`, description: desc, url: `${SITE}/resmi-gazete/${x.date}/`, datePublished: x.date } });
  }
  if (rgArchive[0]) await page({ path: "/resmi-gazete/", title: "Bugünkü Resmî Gazete özeti: sade dille | Harman Haber",
    desc: `Bugünkü (${trDate(rgArchive[0].date)}) Resmî Gazete’deki düzenlemeler, sade Türkçe özet ve kimi etkilediğiyle.`, body: rgBody(rgArchive[0]), appLink: "/#resmigazete",
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: "Bugünkü Resmî Gazete özeti", url: `${SITE}/resmi-gazete/` } });

  // Site haritası, robots.txt, RSS
  const urls = [[`${SITE}/`], [`${SITE}/hakkimizda/`], [`${SITE}/gundem/`], [`${SITE}/haber/`], [`${SITE}/konu/`],
    [SITE + "/karsilastir/", editions[0]?.published],
    ...editions.map(e => [SITE + comparisonPath(e), e.published, "monthly"]),
    ...archive.map(a => [`${SITE}/gundem/${a.date}/`, a.date, a.date === today ? "hourly" : "never"]),
    ...Object.entries(topicPages).map(([slug, p]) => [`${SITE}/konu/${slug}/`, p.mod || p.at, "hourly"]),
    [`${SITE}/rakamlar/`],
    ...Object.entries(detailPages).map(([k, d]) => [`${SITE}/haber/${k}/`, d.mod || d.at, "hourly"]),
    ...(bulletins.length ? [[`${SITE}/bulten/`, bulletins[0].date, "weekly"], ...bulletins.map(b => [`${SITE}/bulten/${b.n}/`, b.date, "never"])] : []),
    ...(rgArchive.length ? [[`${SITE}/resmi-gazete/`, rgArchive[0].date, "daily"]] : []),
    ...rgArchive.map(x => [`${SITE}/resmi-gazete/${x.date}/`, x.date, "never"])];
  await writeFile(new URL("../public/sitemap.xml", import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${esc(u)}</loc>${d ? `<lastmod>${new Date(d).toISOString()}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
  await writeFile(new URL("../public/robots.txt", import.meta.url), `User-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  await writeFile(new URL("../public/llms.txt", import.meta.url), `# Harman Haber

> Türk haber kaynaklarını tek yerde toplayan ve aynı olayı hangi yayının nasıl verdiğini yan yana gösteren Türkçe gündem sitesi. Yaklaşık 15 dakikada bir yenilenir.

Başlıklar yayıncılarındır; haberin asıl kaynağı sayfada bağlantısı verilen yayındır. “Özü” satırları, konu özetleri ve ortak başlıklar yapay zekâyla hazırlanır ve hata içerebilir. Kaynak etiketleri Reuters Enstitüsü ve Medya Sahipliği İzleme (MOM) değerlendirmelerine dayanır.

## Gündem

- [Haber karşılaştırmaları](${SITE}/haber/): en az üç kaynağın verdiği son olaylar, bütün başlıklarıyla
- [Gündem konuları](${SITE}/konu/): konu özetleri ve haberler
- [Gündem arşivi](${SITE}/gundem/): son 30 gün, gün gün
- [Bugünün gündemi](${SITE}/gundem/${today}/)

## Başvuru

- [Rakamlarla Türkiye](${SITE}/rakamlar/): enflasyon, politika faizi, işsizlik ve asgari ücret, resmî kaynaklarıyla
- [Resmî Gazete özeti](${SITE}/resmi-gazete/): günün düzenlemeleri, sade Türkçeyle
- [Harman Haftası](${SITE}/bulten/): pazar bülteni
- [Bir olay, iki manşet](${SITE}/karsilastir/): seçilmiş başlık karşılaştırmaları
- [Hakkımızda](${SITE}/hakkimizda/): yöntem ve izlenen kaynaklar

## Akışlar

- [RSS](${SITE}/rss.xml)
- [Site haritası](${SITE}/sitemap.xml)
`);
  const rssItems = [...archive.slice(0, 10).map(a => ({ t: `${trDate(a.date)} gündemi`, u: `${SITE}/gundem/${a.date}/`, d: a.date + "T08:00:00+03:00", s: a.top.slice(0, 5).map(x => x.t).join(" · ") })),
    ...Object.entries(topicPages).map(([slug, p]) => ({ t: p.title, u: `${SITE}/konu/${slug}/`, d: p.at, s: p.summary || "" })),
    ...bulletins.slice(0, 5).map(b => ({ t: `Harman Haftası ${b.n}`, u: `${SITE}/bulten/${b.n}/`, d: b.date + "T09:00:00+03:00", s: b.satir.join(" · ") })),
    ...rgArchive.slice(0, 10).map(x => ({ t: `${trDate(x.date)} Resmî Gazete özeti`, u: `${SITE}/resmi-gazete/${x.date}/`, d: x.date + "T07:00:00+03:00", s: x.items.slice(0, 4).map(i => i.sade || i.title).join(" · ") }))].sort((a, b) => new Date(b.d) - new Date(a.d)).slice(0, 40);
  for (const e of editions.slice(0, 10)) {
    const u = SITE + comparisonPath(e);
    rssItems.push({ t:e.title, u:u + "?utm_source=rss", guid:u, d:e.published, s:e.headlines.map(h => h.name + ": " + h.title).join(" · ") });
  }
  rssItems.sort((a,b) => Date.parse(b.d) - Date.parse(a.d));
  await writeFile(new URL("../public/rss.xml", import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Harman Haber</title><link>${SITE}/</link><description>Haberin özü, her kaynaktan.</description><language>tr</language>\n${rssItems.map(i => `<item><title>${esc(i.t)}</title><link>${i.u}</link><guid>${i.guid || i.u}</guid><pubDate>${new Date(i.d).toUTCString()}</pubDate><description>${esc(i.s)}</description></item>`).join("\n")}\n</channel></rss>\n`);
  return { topicPages, archive, rgArchive, detailPages, count: Object.keys(topicPages).length + archive.length + rgArchive.length + Object.keys(detailPages).length };
}

// ---- Harman Haftası (pazar bülteni) sayfaları ----
export async function writeBulletins({ list, sources, writtenDetailKeys = new Set() }) {
  if (!list?.length) return 0;
  const dt = d => new Date(d + "T09:00:00+03:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
  const dm = d => new Date(d + "T09:00:00+03:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
  const srcName = id => sources[id]?.name || id;
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  let mi = 0;
  const item = m => { const id = "m" + (++mi); return `<div class="bi" id="${id}"><h3>${esc(m.emoji)} ${esc(m.baslik)}</h3><p>${md(m.metin)}</p>
<p class="muted src">${m.dis ? "Kaynak: " + m.kaynaklar.map(k => `<a href="${esc(k.u)}" rel="nofollow noopener" target="_blank">${esc(k.ad)}</a>`).join(", ")
  : `${m.n} kaynak verdi · ${m.kaynaklar.slice(0, 4).map(k => `<a href="${esc(k.u)}" rel="nofollow noopener" target="_blank">${esc(srcName(k.s))}</a>`).join(", ")}${m.kaynaklar.length > 4 ? " ve diğerleri" : ""}${writtenDetailKeys.has(m.key) ? ` · <a href="/haber/${esc(m.key)}/">Kim nasıl verdi?</a>` : ""}`} · <button class="sh1" data-id="${id}" data-t="${esc(m.emoji + " " + m.baslik)}">Paylaş</button></p></div>`; };
  for (const b of list) {
    mi = 0;
    const sections = b.bolumler || [{ emoji: "📰", ad: "Haftanın olayları", maddeler: b.maddeler }];
    // Paylaşım çubuğu: telefonda sistemin paylaşım menüsü, ayrıca WhatsApp, X, Telegram, LinkedIn ve bağlantı kopyalama
    const shareUrl = `${SITE}/bulten/${b.n}/`, shareText = `Harman Haftası ${b.n}: ${b.satir.slice(0, 3).join(" · ")}`;
    const enc = encodeURIComponent;
    const shareBar = `<div class="shr"><button class="shr-main" data-u="${esc(shareUrl)}" data-t="${esc(shareText)}">↗ Bu sayıyı paylaş</button>
<a href="https://wa.me/?text=${enc(shareText + "\n" + shareUrl)}" target="_blank" rel="noopener" aria-label="WhatsApp’ta paylaş" class="shr-i wa">WhatsApp</a>
<a href="https://x.com/intent/post?text=${enc(shareText)}&url=${enc(shareUrl)}" target="_blank" rel="noopener" aria-label="X’te paylaş" class="shr-i x">X</a>
<a href="https://t.me/share/url?url=${enc(shareUrl)}&text=${enc(shareText)}" target="_blank" rel="noopener" aria-label="Telegram’da paylaş" class="shr-i tg">Telegram</a>
<a href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(shareUrl)}" target="_blank" rel="noopener" aria-label="LinkedIn’de paylaş" class="shr-i li">LinkedIn</a>
<button class="shr-i cp" data-u="${esc(shareUrl)}">Bağlantıyı kopyala</button></div>`;
    const rk = b.rakam ? `<div class="card rk"><p class="muted">🔢 Haftanın rakamı</p><p class="big">${esc(b.rakam.sayi)}</p><p>${esc(b.rakam.aciklama)}</p>${writtenDetailKeys.has(b.rakam.key) ? `<p><a href="/haber/${esc(b.rakam.key)}/">Haberin kaynakları</a></p>` : b.rakam.u ? `<p><a href="${esc(b.rakam.u)}" rel="nofollow noopener" target="_blank">Haber</a></p>` : ""}</div>` : "";
    const others = list.filter(x => x.n !== b.n).slice(0, 6);
    const range = b.aralik ? `${dm(b.aralik[0])} – ${dt(b.aralik[1])} tarihleri arasındaki kayda değer gelişmeler.` : dt(b.date);
    const body = `<style>.shr{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.shr-main{flex:1 1 100%;background:var(--accent);color:#fff;border:0;border-radius:12px;padding:12px 16px;font:700 16px system-ui,sans-serif;cursor:pointer}.shr-i{flex:1 1 auto;text-align:center;text-decoration:none;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:10px;padding:8px 10px;font:600 14px system-ui,sans-serif;cursor:pointer}.shr-i.wa{color:#128C7E}.shr-i.tg{color:#229ED9}.shr-i.li{color:#0A66C2}.sh1{border:0;background:none;color:var(--accent);font:inherit;padding:0;cursor:pointer;text-decoration:underline}.bi:target{background:color-mix(in srgb,var(--accent) 8%,transparent);border-radius:10px}.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink);color:var(--surface);padding:10px 16px;border-radius:10px;font-size:14px}
.bi{border-top:1px solid var(--line);padding:14px 0}.bi:first-of-type{border-top:0;padding-top:4px}.bi h3{margin:0 0 6px;font-size:19px;line-height:1.3}.bi p{margin:6px 0}.bi .src{font-size:13px}.rk .big{font-size:44px;font-weight:800;margin:4px 0;color:var(--accent)}.satir{font-size:17px;line-height:1.75;margin:8px 0 14px}.sec h2{margin:0 0 4px}</style>
<p class="muted">Harman Haftası · Sayı ${b.n} · ${dt(b.date)}</p>
<h1>Harman Haftası: ${b.n}</h1>
<p class="muted">${esc(range)}</p>
<p class="satir">${b.satir.map(esc).join("<br>")}</p>
${shareBar}
${b.giris ? `<p>${esc(b.giris)}</p>` : ""}
${sections.map(sc => `<div class="card sec"><h2>${esc(sc.emoji)} ${esc(sc.ad)}</h2>${sc.maddeler.map(item).join("")}</div>`).join("")}
${rk}
<div class="card"><b>Her pazar sabahı yeni sayı.</b> Takip etmek için: <a href="/rss.xml">RSS</a> · Harman Haber bildirimlerine abone olanlara pazar sabahı bildirim gider. <p class="muted">Türkiye ve dünya bölümleri Harman Haber’in izlediği yayınlardan, teknoloji, yapay zekâ ve bilim bölümleri uluslararası yayınlardan yapay zekâ yardımıyla hazırlanır; her maddenin kaynaklarına bağlantı verilir.</p></div>
<h2>Beğendiysen paylaş</h2>${shareBar}
<script>
(function(){
  function toast(t){ var d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(function(){ d.remove(); }, 2200); }
  function copy(u){ (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function(){ toast("Bağlantı kopyalandı"); }, function(){ prompt("Bağlantıyı kopyala:", u); }); }
  function share(t, u){ if (navigator.share) navigator.share({ title: "Harman Haftası", text: t, url: u }).catch(function(){}); else copy(u); }
  document.querySelectorAll(".shr-main").forEach(function(b){ b.onclick = function(){ share(b.dataset.t, b.dataset.u); }; });
  document.querySelectorAll(".shr-i.cp").forEach(function(b){ b.onclick = function(){ copy(b.dataset.u); }; });
  document.querySelectorAll(".sh1").forEach(function(b){ b.onclick = function(){ share(b.dataset.t + " (Harman Haftası)", location.origin + location.pathname + "#" + b.dataset.id); }; });
})();
</script>
${others.length ? `<h2>Önceki sayılar</h2><div class="card"><ul class="l">${others.map(x => `<li><a href="/bulten/${x.n}/">Harman Haftası: ${x.n}</a><small>${dt(x.date)} · ${esc(x.satir.slice(0, 2).join(" · "))}</small></li>`).join("")}</ul></div>` : ""}`;
    const desc = b.satir.join(" ").slice(0, 300);
    await page({ path: `/bulten/${b.n}/`, crumbs: [["Harman Haftası", "/bulten/"]], title: `Harman Haftası: ${b.n} · ${dt(b.date)} | Harman Haber`, desc, body, appLink: "/",
      jsonld: { "@context": "https://schema.org", "@type": "Article", headline: `Harman Haftası: ${b.n}`, datePublished: b.date, description: desc, publisher: { "@type": "Organization", name: "Harman Haber", url: SITE }, url: `${SITE}/bulten/${b.n}/` } });
  }
  const b0 = list[0];
  await page({ path: "/bulten/", title: "Harman Haftası: pazar bülteni | Harman Haber", desc: "Her pazar sabahı haftanın Türkiye, dünya, teknoloji, yapay zekâ ve bilim gündemi. Son sayı: " + b0.satir.join(" "),
    body: `<h1>Harman Haftası</h1><p>Her pazar sabahı haftanın Türkiye ve dünya gündemi, teknoloji, yapay zekâ ve bilim gelişmeleri; kısa, tarafsız ve kaynaklarıyla.</p><div class="card"><ul class="l">${list.map(x => `<li><a href="/bulten/${x.n}/">Sayı ${x.n} · ${dt(x.date)}</a><small>${esc(x.satir.slice(0, 3).join(" · "))}</small></li>`).join("")}</ul></div>`,
    jsonld: { "@context": "https://schema.org", "@type": "CollectionPage", name: "Harman Haftası", url: `${SITE}/bulten/` } });
  return list.length;
}

// ---- Rakamlarla Türkiye ----
export async function writeRakamlar({ gostergeler, markets, takvim }) {
  const fmt = (v, b) => b === "TL" ? v.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " TL" : "%" + v.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  const d = x => new Date(x + "T12:00:00+03:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  const cards = gostergeler.map(g => {
    const diff = g.deger - g.onceki, nx = (takvim || []).find(e => e.id === g.sonraki);
    const ch = g.birim === "TL" ? `%${((diff / g.onceki) * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} artış` : `${diff >= 0 ? "+" : "−"}${Math.abs(diff).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} puan`;
    return `<div class="card gx"><p class="muted">${esc(g.ad)}</p><p class="big">${fmt(g.deger, g.birim)}</p><p>${esc(g.donem)} · önceki: ${fmt(g.onceki, g.birim)} (${esc(g.oncekiDonem)}), ${ch}</p>${g.ek ? `<p class="muted">${esc(g.ek)}</p>` : ""}<p class="muted">Kaynak: <a href="${esc(g.url)}" rel="nofollow noopener" target="_blank">${esc(g.kaynak)}</a> · son kontrol ${d(g.kontrol)}${nx ? ` · sıradaki açıklama: ${d(nx.tarih)}${nx.saat ? " " + nx.saat : ""}` : ""}</p></div>`;
  }).join("");
  const mk = (markets?.items || []).map(m => `<li><b>${esc(m.label)}</b><small>${esc(String(m.value.toLocaleString("tr-TR", { maximumFractionDigits: 2 })))}${m.unit ? " " + esc(m.unit) : ""} · günlük %${m.change.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}</small></li>`).join("");
  const body = `<style>.gx .big{font-size:40px;font-weight:800;margin:2px 0;color:var(--accent)}.gx p{margin:4px 0}</style>
<h1>Rakamlarla Türkiye</h1><p>Enflasyon, politika faizi, işsizlik ve asgari ücretin son resmî değerleri; kur, altın ve borsanın canlı durumu. Değerler her resmî açıklamadan sonra güncellenir.</p>
${cards}
${mk ? `<h2>Piyasalar</h2><div class="card"><ul class="l">${mk}</ul><p class="muted">Kaynak: ${esc(markets.source || "")}. Anlık değildir, yatırım tavsiyesi değildir.</p></div>` : ""}`;
  await page({ path: "/rakamlar/", title: "Rakamlarla Türkiye: enflasyon, faiz, işsizlik, asgari ücret | Harman Haber", desc: gostergeler.map(g => g.ad + " " + fmt(g.deger, g.birim) + " (" + g.donem + ")").join(" · "), body, appLink: "/#rakamlar",
    jsonld: { "@context": "https://schema.org", "@type": "Dataset", name: "Rakamlarla Türkiye", description: "Türkiye’nin temel ekonomik göstergelerinin son resmî değerleri", url: `${SITE}/rakamlar/`, creator: ORG, isAccessibleForFree: true,
      dateModified: gostergeler.map(g => g.kontrol).sort().at(-1),
      variableMeasured: gostergeler.map(g => ({ "@type": "PropertyValue", name: `${g.ad} (${g.donem})`, value: g.deger, unitText: g.birim, url: g.url })) } });
}
