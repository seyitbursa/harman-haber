// Kalıcı regresyon testleri: güncellemeden önce çalışır; biri başarısız olursa yayın yapılmaz.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { wordHit, matchTopic, SENSITIVE } from "./topics.mjs";
import { mergeByGist } from "./cluster.mjs";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("  ✓ " + name); };

t("Kısa kelime yalnızca ekli biçimiyle eşleşir (fon ≠ fonksiyon)", () => {
  assert.equal(wordHit("fon", ["fonksiyonel"]), false);
  assert.equal(wordHit("fon", ["fonu"]), true);
  assert.equal(wordHit("fon", ["fondan"]), true);
});

// Dış incelemede bulunan hata (20 Kasım 2026): bir futbolcunun haberi, başka bir kişinin yakalandığı fon soruşturmasına bağlanmıştı
const spor = { category: "spor", items: [{ title: "Serdar Dursun'dan Osimhen yorumu", gist: "Serdar Dursun, Osimhen'in fonksiyonel bir oyuncu olduğunu, soruşturma sürecini bilmediğini söyledi." }] };
const adli = { category: "gundem", items: [{ title: "Fon soruşturmasında yeni gelişme: Serdar Altınbaş Çekya'da yakalandı", gist: "" }] };
t("Fon soruşturması konusu hassas sayılır", () => assert.ok(SENSITIVE.test("Fon soruşturması")));
t("Spor haberi fon soruşturması konusuna girmez", () => assert.equal(matchTopic("Fon soruşturması", spor, { dominantCat: "gundem", sensitive: true }), false));
t("Asıl soruşturma haberi konuya girer", () => assert.equal(matchTopic("Fon soruşturması", adli, { dominantCat: "gundem", sensitive: true }), true));
t("Ad benzerliği tek başına eşleşme sayılmaz (Serdar Dursun ≠ Serdar Altınbaş)", () => assert.equal(matchTopic("Serdar Altınbaş", spor, { sensitive: true }), false));

t("Aynı açıklamayı farklı başlıklarla veren haberler özete göre birleşir", () => {
  const mk = (id, src, title, gist) => ({ id, category: "dunya", date: "2026-11-20T10:00:00Z", first: "2026-11-20T10:00:00Z", items: [{ source: src, title, gist, url: id }] });
  const filler = Array.from({ length: 40 }, (_, k) => mk("f" + k, "s" + k, "Konu " + k + " hakkında farklı bir gelişme yaşandı", "Bambaşka bir olay " + k + " numaralı şehirde oldu."));
  const st = [
    mk("a", "sozcu", "Trump'tan yurt dışı veri merkezlerine vergi tehdidi", "ABD Başkanı Trump, yurt dışında veri merkezi kuran şirketlere ek vergi uygulanacağını açıkladı."),
    mk("b", "aksam", "Trump yabancı ülkelerdeki veri merkezi yatırımlarını hedef aldı", "ABD Başkanı Trump, yurt dışında veri merkezi kuran şirketlere ek vergi getirileceğini duyurdu."),
    mk("c", "star", "Trump: Veri merkezlerini dışarıda kuranlar vergi ödeyecek", "Trump, yurt dışında veri merkezi kuran şirketlerin ek vergi ödeyeceğini söyledi."),
    mk("d", "ntv", "Trump Çin ziyaretini tamamladı", "ABD Başkanı Trump, Çin'deki temaslarını tamamlayarak ülkesine döndü."),
    mk("g", "trt", "İsrail'in Gazze saldırılarında 7 Filistinli hayatını kaybetti", "İsrail ordusunun Gazze Şeridi'ne düzenlediği saldırılarda 7 kişi hayatını kaybetti, enkaz altında arama sürüyor."),
    mk("k", "bbc", "Kiev'de Rusya'nın saldırısı sonrası enkazda arama", "Rusya'nın Kiev'e düzenlediği saldırılarda 7 kişi hayatını kaybetti, enkaz altında arama sürüyor."),
    ...filler
  ];
  mergeByGist(st);
  const tr = st.filter(s => s.items.some(i => /veri merkez/i.test(i.title)));
  assert.equal(tr.length, 1, "veri merkezi haberleri tek hikâyede olmalı");
  assert.equal(tr[0].items.length, 3);
  assert.ok(st.some(s => s.id === "d"), "ilgisiz Trump haberi ayrı kalmalı");
  assert.ok(st.some(s => s.id === "g") && st.some(s => s.id === "k"), "Gazze ve Kiev saldırıları ayrı kalmalı");
});
import { trendingTopics } from "./topics.mjs";
t("Birden çok kişiyi kapsayan tek ad konu olmaz (Serdar)", () => {
  const now = new Date().toISOString(); let k = 0;
  const mk = (src, title) => ({ id: "s" + (k++), category: "gundem", date: now, items: [{ source: src, title, date: now }] });
  const st = [mk("a","Fon soruşturmasında Serdar Altınbaş yakalandı"), mk("b","Serdar Altınbaş Çekya'da gözaltına alındı"), mk("c","Serdar Altınbaş için iade süreci"),
              mk("d","Serdar Dursun'dan Osimhen yorumu"), mk("e","Serdar Dursun golle döndü"), mk("f","Serdar Dursun milli takıma çağrıldı")];
  const labels = trendingTopics(st, { minSources: 3 }).map(x => x.label);
  assert.ok(!labels.includes("Serdar"), "tek başına 'Serdar' konu olmamalı: " + labels.join(", "));
});
import { coherent } from "./topics.mjs";
t("Tek kelimelik konu (İHA) ilgisiz olayları zaman çizelgesine toplamaz", () => {
  const mk = (id, n, title) => ({ id, date: "2026-11-29T10:00:00Z", items: Array.from({ length: n }, (_, k) => ({ source: "s" + k, title })) });
  const st = [mk("a", 3, "Rize’de çay bahçesine İHA düştü: 4 evin camları kırıldı"), mk("b", 1, "Rize’de düşen İHA’nın çay bahçesinde evlere verdiği hasar tespit edildi"),
              mk("c", 1, "Ukrayna: Rusya bu hafta 1960’tan fazla İHA ile saldırdı"), mk("d", 1, "Bayraktar 20 yıllık İHA hikayesini anlattı")];
  const kept = coherent(st, "İHA").map(s => s.id);
  assert.deepEqual(kept.sort(), ["a", "b"]);
});
// Bülten sayfasını gerçek üreticilerle, yayın klasörüne dokunmadan dene.
const fixture = await mkdtemp(join(tmpdir(), "harman-bulten-test-"));
try {
  for (const dir of ["data", "scripts", "public"]) await mkdir(join(fixture, dir));
  await writeFile(join(fixture, "data/comparisons.json"), "[]");
  for (const f of ["static.mjs", "logo-inline.svg"]) await copyFile(new URL(f, import.meta.url), join(fixture, "scripts", f));
  const { buildStatic, writeBulletins } = await import(pathToFileURL(join(fixture, "scripts/static.mjs")));
  const date = days => new Date(Date.now() - days * 864e5).toISOString();
  const detail = (at, u) => ({ t: "Örnek haber", hl: [], at, items: [{ t: "Örnek haber", u, s: "a" }] });
  const sources = { a: { name: "Yayıncı" } };
  const u = "https://example.test/yayinci?x=1&y=2";
  const numberUrl = "https://example.test/rakam";
  const list = ["fresh", "expired", "missing"].map((key, i) => ({
    n: i + 1, date: date(0).slice(0, 10), satir: ["Örnek bülten"],
    maddeler: [{ emoji: "📰", baslik: "Örnek haber", metin: "Bülten metni", n: 1, key, kaynaklar: [{ u, s: "a" }] }],
    rakam: { sayi: "42", aciklama: "Bir sayı", key, u: i === 2 ? null : numberUrl },
  }));
  const writtenDetailKeys = new Set();
  const args = { stories: [], topics: [], sources, bulletins: list, writtenDetailKeys,
    prev: { detailPages: { fresh: detail(date(4), u), expired: detail(date(8), numberUrl) },
      topicPages: {
        current: { title: "Mevcut konu", items: [], at: date(1) },
        expired: { title: "Süresi dolan konu", items: [], at: date(15) },
      },
      archive: [{ date: date(16).slice(0, 10), top: [], topics: [
        { slug: "current", title: "Mevcut konu" },
        { slug: "expired", title: "Süresi dolan konu", summary: "Özet arşivde kalır." },
        { slug: "never-written", title: "Dosyası olmayan konu" },
      ] }],
    } };
  await buildStatic(args);
  await writeBulletins({ list, sources, writtenDetailKeys });
  const readPublic = f => readFile(join(fixture, "public", f), "utf8");
  const [oldDay, about, sitemap, robots] = await Promise.all([
    readPublic("gundem/" + args.prev.archive[0].date + "/index.html"),
    readPublic("hakkimizda/index.html"), readPublic("sitemap.xml"), readPublic("robots.txt"),
  ]);
  t("Gündem arşivi yalnız yayınlanan konu bağlantılarını gösterir; eski özetleri korur", () => {
    assert.ok(oldDay.includes('href="/konu/current/"'));
    assert.ok(oldDay.includes("Özet arşivde kalır."));
    assert.ok(oldDay.includes("Dosyası olmayan konu"));
    assert.doesNotMatch(oldDay, /href="\/konu\/(expired|never-written)\//);
    assert.doesNotMatch(sitemap, /\/konu\/expired\//);
  });
  t("Kalıcı Hakkımızda sayfası kendi adresiyle site haritasında bulunur", () => {
    assert.ok(about.includes('<h1>Harman Haber nedir?</h1>'));
    assert.ok(about.includes('<link rel="canonical" href="https://harmanhaber.app/hakkimizda/">'));
    assert.ok(sitemap.includes("<loc>https://harmanhaber.app/hakkimizda/</loc>"));
    assert.ok(sitemap.includes("<loc>https://harmanhaber.app/</loc></url>"));
    assert.doesNotMatch(sitemap, /<changefreq>/);
  });
  t("Arama tarayıcıları ve site haritası robots.txt üzerinden erişilebilir", () => {
    assert.match(robots, /User-agent: OAI-SearchBot\nAllow: \//);
    assert.match(robots, /User-agent: \*\nAllow: \//);
    assert.match(robots, /Sitemap: https:\/\/harmanhaber\.app\/sitemap\.xml/);
    assert.doesNotMatch(robots, /GPTBot/);
  });
  const readIssue = n => readFile(join(fixture, "public/bulten", String(n), "index.html"), "utf8");
  const [fresh, expired, missing] = await Promise.all([1, 2, 3].map(readIssue));
  t("Bülten yalnız bu derlemede yazılan haber detaylarına bağlanır", () => {
    assert.deepEqual([...writtenDetailKeys], ["fresh"]);
    assert.ok(fresh.includes('href="/haber/fresh/">Kim nasıl verdi?</a>'));
    assert.ok(fresh.includes('href="/haber/fresh/">Haberin kaynakları</a>'));
    assert.ok(!fresh.includes(numberUrl));
    assert.ok(!expired.includes("/haber/expired/"));
    assert.ok(!missing.includes("/haber/missing/"));
  });
  t("Bültende detay yoksa yayıncı bağlantıları korunur ve boş bağlantı çıkmaz", () => {
    assert.ok(expired.includes('href="https://example.test/yayinci?x=1&amp;y=2"'));
    assert.ok(expired.includes('href="' + numberUrl + '"'));
    assert.ok(missing.includes('href="https://example.test/yayinci?x=1&amp;y=2"'));
    assert.ok(!missing.includes('href=""'));
  });
} finally {
  await rm(fixture, { recursive: true, force: true });
}
console.log(n + " test geçti.");
