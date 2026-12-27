// Kalıcı regresyon testleri: güncellemeden önce çalışır; biri başarısız olursa yayın yapılmaz.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { wordHit, matchTopic, SENSITIVE } from "./topics.mjs";
import { mergeByGist, mergeSplit } from "./cluster.mjs";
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
t("Ortak kaynağı olan ikiye bölünmüş olay birleşir, her kaynaktan tek haber kalır", () => {
  const mk = (id, titles) => ({ id, category: "gundem", date: "2026-12-27T10:00:00Z", first: "2026-12-27T09:00:00Z", items: Object.entries(titles).map(([source, title]) => ({ source, title, url: id + "-" + source })) });
  const st = [
    mk("a", { ntv: "Van Muradiye afet bölgesi ilan edildi", trt: "Muradiye Genel Hayata Etkili Afet Bölgesi ilan edildi", ahaber: "Van'da deprem sonrası eğitime ara uzatıldı" }),
    mk("b", { haberturk: "Muradiye, afet bölgesi ilan edildi", ahaber: "Van Muradiye genel hayata etkili afet bölgesi ilan edildi", ekonomim: "Van'ın Muradiye ilçesi afet bölgesi ilan edildi" }),
    mk("c", { ntv: "Van Muradiye'de hasar tespit çalışmaları tamamlandı", trt: "Van'da hasar tespit çalışmaları tamamlandı" }),
    ...Array.from({ length: 40 }, (_, k) => mk("f" + k, { x: "Konu " + k + " hakkında farklı bir gelişme yaşandı" })),
  ];
  assert.equal(mergeSplit(st), 1);
  const s = st.find(x => x.id === "a");
  assert.deepEqual(s.items.map(i => i.source).sort(), ["ahaber", "ekonomim", "haberturk", "ntv", "trt"]);
  assert.match(s.items.find(i => i.source === "ahaber").title, /afet bölgesi/);
  assert.deepEqual(s.also, ["a-ahaber"]);
  assert.ok(st.some(x => x.id === "c"), "hasar tespiti ayrı olay olarak kalmalı");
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
  // Arama görünürlüğü: üç kaynaklı bir olay ve konusuyla ikinci derleme
  const three = { id: "o1", category: "gundem", date: date(0), first: date(0), neutral: "Meclis </script> bütçeyi kabul etti",
    items: ["a", "b", "c"].map(x => ({ source: x, title: "Bütçe kabul edildi " + x, url: "https://example.test/" + x, date: date(0), gist: "Bütçe kabul edildi." })) };
  const run = async (stories, prev) => {
    await rm(join(fixture, "indexnow.json"), { force: true });
    const out = await buildStatic({ stories, sources, prev, topics: [{ slug: "butce", title: "Bütçe", storyIds: ["o1"] }] });
    return { out, ping: JSON.parse(await readFile(join(fixture, "indexnow.json"), "utf8").catch(() => "null")) };
  };
  const one = await run([three], { archive: [] });
  const key = Object.keys(one.out.detailPages)[0];
  const read2 = f => readFile(join(fixture, "public", f), "utf8");
  const [haber, konu, haberHub, konuHub, gun, map2, llms, home] = await Promise.all([`haber/${key}/index.html`, "konu/butce/index.html", "haber/index.html", "konu/index.html",
    `gundem/${one.out.archive[0].date}/index.html`, "sitemap.xml", "llms.txt", "../on-yukleme.html"].map(read2));
  t("Haber, konu, gündem ve dizin sayfaları birbirine bağlıdır", () => {
    const h = `href="/haber/${key}/"`;
    for (const page of [konu, haberHub, gun, home]) assert.ok(page.includes(h));
    assert.ok(haber.includes('href="/konu/butce/"') && konuHub.includes('href="/konu/butce/"'));
    assert.ok(map2.includes("<loc>https://harmanhaber.app/haber/</loc>") && map2.includes("<loc>https://harmanhaber.app/konu/</loc>"));
    assert.ok(llms.startsWith("# Harman Haber\n"));
  });
  t("Yapısal veri geçerli JSON'dur ve başlıktaki </script> betiği kapatamaz", () => {
    const ld = JSON.parse(haber.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld[0].name, "Meclis </script> bütçeyi kabul etti");
    assert.equal(ld[0].publisher.name, "Harman Haber");
    assert.deepEqual(ld[1].itemListElement.map(x => x.position), [1, 2, 3]);
  });
  const same = await run([three], one.out);
  const more = await run([{ ...three, items: [...three.items, { source: "d", title: "Bütçe geçti", url: "https://example.test/d", date: date(0) }] }], one.out);
  t("Değişmeyen sayfanın lastmod'u korunur; IndexNow'a yalnız değişen adresler gider", () => {
    assert.equal(one.ping.urlList.length, 2);
    assert.equal(same.ping, null);
    assert.equal(same.out.detailPages[key].mod, one.out.detailPages[key].mod);
    assert.equal(same.out.topicPages.butce.mod, one.out.topicPages.butce.mod);
    assert.deepEqual(more.ping.urlList.sort(), [`https://harmanhaber.app/haber/${key}/`, "https://harmanhaber.app/konu/butce/"]);
  });
  const keyFile = await readFile(new URL(`../public/${one.ping.key}.txt`, import.meta.url), "utf8");
  t("IndexNow anahtar dosyası yayın klasöründedir", () => assert.equal(keyFile.trim(), one.ping.key));
} finally {
  await rm(fixture, { recursive: true, force: true });
}
// Internet gündemi: tarayıcıda çalışan gerçek eşleştiriciyi, DOM olmadan aynı kaynak kodundan test et.
{
  const {runInNewContext}=await import("node:vm");
  const html=await readFile(new URL("../public/index.html",import.meta.url),"utf8");
  const net=html.split("// @@INTERNET_MATCH\n")[1].split("// @@INTERNET_MATCH_END")[0];
  const fold=html.match(/^const norm = .*$/m)[0]+"\n"+html.match(/^const fold = .*$/m)[0];
  const {netProfile,netNews,netCatalog,netEvidence,crossHits}=runInNewContext(fold+"\n"+net+"\n;({netProfile,netNews,netCatalog,netEvidence,crossHits})");
  const profile=(name,source="y")=>netProfile({name},source);
  t("YouTube: tek başına NASIL genel haberler ile eşleşmez",()=>assert.equal(profile("NASIL"),null));
  t("YouTube: Minecraft videosu ölüm ve askerî haberlerle eşleşmez",()=>{
    assert.equal(netEvidence(profile("0 Yaşından 100 Yaşına: Hayat Simülatörü (Minecraft)"),"Bekir Bozdağ'a veda | Cumhurbaşkanı Erdoğan gözyaşlarını tutamadı"),0);
    assert.equal(netEvidence(profile("Minecraft'ta SU ALTINDA BİR TRANSFORMER BULDUK!"),"Mavi Vatan için KILIÇ mesaisi... Su altında sürü halinde görev yapacak"),0);
  });
  t("YouTube: aynı seriden olsa da çekim, başka bir GTA 6 haberiyle eşleşmez",()=>{
    assert.equal(netEvidence(profile("GTA 6 DA 24 SAAT SÜPERMARKETTE KALDIM - GTA 6"),"GTA 6’da hareketsiz güvercin hatası gündem oldu"),0);
  });
  t("YouTube: Avengers fragmanı kalır, Simpsons fragmanı elenir",()=>{
    const q=profile("Avengers Doomsday Yeni Sahneler Ve Tanıtım Fragmanları İnceleme! THOR VS FANTASTİK DÖRTLÜ");
    assert.equal(netEvidence(q,"Avengers: Doomsday yeni fragmanı yayınlandı"),4);
    assert.equal(netEvidence(q,"The Simpsons 20 Yıl Sonra Beyaz Perdeye Dönüyor: İlk Fragman Marvel’ı Tiye Aldı!"),0);
  });
  t("YouTube: aynı haberin özeti kısaltılmış fragman ismini doğrulayabilir",()=>{
    const q=profile("Godzilla x Kong: Supernova | Official Teaser Trailer");
    const st={date:"2026-12-09",items:[{title:"Yeni Godzilla x Kong filminden beklenen fragman geldi",gist:"Godzilla x Kong: Supernova filminden ilk resmi fragman yayınlandı."}]};
    assert.equal(netNews(q,netCatalog([st],"y",new Set()))[0]?.item.title,st.items[0].title);
    assert.equal(netNews(q,netCatalog([{...st,items:[{...st.items[0],gist:"Godzilla x Kong serisinin eski filmi yayınlandı."}]}],"y",new Set())).length,0);
    assert.equal(netNews(q,netCatalog([{...st,items:[{...st.items[0],gist:""},{title:"Başka filmin haberi",gist:st.items[0].gist}]}],"y",new Set())).length,0);
  });
  t("İnternet gündemi: görünür eşleşen başlık gösterilir; kapalı kaynak gösterilmez",()=>{
    const st={date:"2026-12-09",items:[{title:"Bir başka başlık",source:"a"},{title:"Yeni AYM başkanı Muhterem İnce'den açıklama",source:"b"}]};
    const q=profile("Muhterem İnce","x");
    assert.equal(netNews(q,netCatalog([st],"x",new Set()))[0]?.item.source,"b");
    assert.equal(netNews(q,netCatalog([st],"x",new Set(["b"]))).length,0);
  });
  t("İnternet gündemi: Beyoğluspor ≠ Reha Beyoğlu; Okan ve hükûmet belirsizdir",()=>{
    assert.equal(profile("Okan","x"),null); assert.equal(profile("hükûmet","g"),null);
    assert.equal(netEvidence(profile("Beyoğluspor","w"),"Reha Beyoğlu pencereden atladı"),0);
    assert.equal(netEvidence(profile("Necati Akpınar","w"),"Necati Akpınar için uğurlama töreni düzenlendi"),4);
  });
  t("İnternet gündemi: yıl korunur, Google'dan gelen ilişkisiz haber elenir",()=>{
    const q=profile("2027 pasaport ücretleri","g");
    assert.ok(netEvidence(q,"Pasaport ücretleri yeni tutar listesi 2027"));
    assert.equal(netEvidence(q,"Pasaport ücretleri yeni tutar listesi 2026"),0);
    assert.equal(netEvidence(profile("meteoroloji ankara","g"),"Ankara’da yarın okullar tatil mi?"),0);
  });
  t("İnternet gündemi: Türkçe ekler ve birleşik etiketler çalışır",()=>{
    assert.ok(netEvidence(profile("#AsgariÜcret","x"),"Asgari ücrette ikinci toplantının tarihi belli oldu"));
    assert.equal(netEvidence(profile("Bekir Bozdağ","w"),"Bekir Bozdağ'a veda"),4);
    assert.ok(netEvidence(profile("msb","g"),"Milli Savunma Bakanlığının bütçesi görüşüldü"));
  });
  t("Spotify: şarkı ve sanatçı aynı başlıkta olmalı, tekil kelime yeterli değil",()=>{
    const q=netProfile({name:"Emir Can İğrek – Geçmiş Geçmişte",artist:"Emir Can İğrek",trackName:"Geçmiş Geçmişte"},"s");
    assert.equal(netEvidence(q,"Adele ve Amy Winehouse’un okulunda soruşturma"),0);
    assert.equal(netEvidence(q,"Emir Can İğrek: Geçmiş Geçmişte şarkısını yayımladı"),4);
    assert.equal(netEvidence(q,"Geçmiş Geçmişte şarkısını başka sanatçı yayımladı"),0);
  });
  t("İnternet gündemi: başka listede rozeti yalnız iki yönlü sağlam eşleşmede gelir",()=>{
    const title={name:"Necati Akpınar"}, lists={x:[title],w:[{name:"Necati Akpınar"}],g:[{name:"Necati Yıldız"}]};
    assert.equal(crossHits(title,netProfile(title,"x"),lists,"x").join(","),"Vikipedi");
  });
}
console.log(n + " test geçti.");

await import("./books.test.mjs");
