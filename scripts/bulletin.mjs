// Pazar bülteni: "Harman Haftası". Dünya Halleri benzeri bölümlü yapı:
//   🇹🇷 Türkiye Gündemi · 🌍 Dünya Gündemi · 💻 Teknoloji · 🤖 Yapay Zekâ Gündemi · 🔬 Bilim ve Sağlık · 🔢 Haftanın rakamı
// Türkiye ve dünya bölümleri sitenin kendi haberlerinden; teknoloji, yapay zekâ ve bilim bölümleri uluslararası
// kaynaklar havuzundan (scripts/intl.mjs) hazırlanır. Her madde kaynaklarına bağlanır; tarafsız dil zorunludur.
const trNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", weekday: "short", hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(x => [x.type, x.value])); return { wd: p.weekday, h: +p.hour, date: `${p.year}-${p.month}-${p.day}` }; };
const STRONG = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
const STYLE = `Yazım kuralları:
- Her madde 3-5 cümle: önce ne olduğunu, sonra bağlamı (neden şimdi, öncesinde ne vardı), sonra neden önemli olduğunu ya da sonraki adımı anlat. Okuru merak ettiren ama abartısız, akıcı bir dil kullan.
- Başlıkları Türkçe cümle düzeninde yaz: yalnızca ilk harf ve özel adlar büyük (ör. "Nvidia, Güneydoğu Asya’ya sevkiyatı durdurdu").
- Her maddede yalnızca en önemli 1-3 sayıyı ya da ifadeyi **çift yıldız** içinde yaz (ör. **13 milyar euro**); ülke ve kişi adlarını kalın yazma.
- Yalnızca verilen bilgileri kullan; yeni bilgi, rakam ya da tahmin ekleme. Kaynak metni kelime kelime çevirme, kendi cümlelerinle yaz; 5 kelimeden uzun alıntı yapma.
- Tarafsız ol; kişisel yorum, şaka ve taraf tutan sıfat kullanma. Siyasi konularda kimin ne dediğini aktar.
- "Neden önemli" kısmını da yalnızca verilen bilgiye dayandır. "…olarak değerlendiriliyor", "…kapısını aralayabilir", "…dikkatli olunması öneriliyor", "gündemdeki yerini koruyor" gibi kalıp, tahmin ve tavsiye cümleleri kurma. Söylenecek bağlam yoksa maddeyi 2-3 cümlede bitir.
- "kanca": bu maddeyi bültenin en üstünde tanıtacak, emoji ile başlayan 4-8 kelimelik merak uyandırıcı bir ifade (soru olabilir).`;
const PROMPT_TR = `Sen "Harman Haftası" adlı haftalık Türkçe haber bülteninin editörüsün. Aşağıda bu haftanın Türkiye ve dünya gündeminden, en çok kaynağın verdiği olaylar numaralı olarak var.
Şunları hazırla:
- "turkiye": Türkiye gündeminden 4 madde (siyaset, ekonomi, toplum; aynı konuyu iki kez seçme).
- "dunya": dünya gündeminden 2 ya da 3 madde (Türkiye dışı olaylar).
- Her madde: {"nos":[olay numaraları], "emoji":"…", "baslik":"en fazla 9 kelime", "metin":"…", "kanca":"…"}
- "rakam": haftanın dikkat çeken sayısı {"no": olay numarası, "sayi":"…", "aciklama":"tek cümle"}; sayı özetlerde geçmeli.
- "giris": bülteni açan 2 cümle; haftanın genel havası.
${STYLE}
Yalnızca şu biçimde JSON dizi döndür (tek elemanlı): [{"giris":"…","turkiye":[…],"dunya":[…],"rakam":{…}}]`;
const PROMPT_WORLD = `Sen "Harman Haftası" adlı haftalık Türkçe bültenin teknoloji ve bilim editörüsün. Aşağıda bu hafta dünya basınında çıkan teknoloji, yapay zekâ, bilim ve sağlık haberleri numaralı olarak var (İngilizce başlık ve kısa özet, kaynak adı, kaç farklı yayının verdiği).
Türk okur için şunları hazırla:
- "teknoloji": 3 ya da 4 madde (şirketler, cihazlar, internet, uzay, otomotiv, siber güvenlik).
- "yapayzeka": 3 ya da 4 madde (modeller, şirketler, düzenlemeler, araştırmalar, tartışmalar).
- "bilim": 2 ya da 3 madde (bilim ve sağlık araştırmaları; insanların gündelik hayatına dokunanları seç).
- Her madde: {"nos":[haber numaraları; aynı olayı anlatan birden çok haber varsa hepsi], "emoji":"…", "baslik":"en fazla 9 kelime, Türkçe", "metin":"…", "kanca":"…"}
- Önceliği birden çok yayının verdiği, etkisi geniş haberlere ver. Ürün tanıtımlarını reklam diline kaçmadan anlat. Sağlık haberlerinde tavsiye verme; çalışmanın ne bulduğunu ve sınırlarını (ör. farelerde yapıldı) belirt.
${STYLE}
Yalnızca şu biçimde JSON dizi döndür (tek elemanlı): [{"teknoloji":[…],"yapayzeka":[…],"bilim":[…]}]`;

// Uluslararası haberlerde aynı olayı veren yayınları say (başlık kelimelerinin örtüşmesiyle)
const STOPW = new Set("the a an and or of to in on for with by from at as is are was were be has have will its it this that new how why what after over into about says said than more just your you their they his her apple".split(" "));
const toks = t => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(w => w.length >= 4 && !STOPW.has(w)).map(w => w.slice(0, 6)));
function rankWorld(items) {
  const T = items.map(i => toks(i.t + " " + i.sn.slice(0, 120)));
  const df = new Map(); T.forEach(s => s.forEach(w => df.set(w, (df.get(w) || 0) + 1)));
  const rare = w => (df.get(w) || 0) <= Math.max(3, items.length * 0.02);
  return items.map((it, a) => {
    const same = new Set([it.s]);
    for (let b = 0; b < items.length; b++) if (a !== b) { let r = 0, sh = 0; for (const w of T[a]) if (T[b].has(w)) { sh++; if (rare(w)) r++; } if (r >= 2 && sh >= 3) same.add(items[b].s); }
    const ageDays = (Date.now() - new Date(it.d)) / 864e5;
    return { ...it, cov: same.size, score: same.size * 2 - ageDays * 0.15 };
  });
}
// Hacker News’te yalnız kalan (başka yayının vermediği) bağlantılar genelde fazla teknik/niş: aday yapılmaz
const pickTop = (arr, tur, n) => arr.filter(i => tur.includes(i.tur) && !(i.s === "Hacker News" && i.cov < 2)).sort((a, b) => b.score - a.score).slice(0, n);

export async function weeklyBulletin({ prev, archive, detailPages, intl, key, usage, callGeminiRaw, articleText, force, log = console.log }) {
  let list = prev?.list || [];
  const now = trNow();
  const due = force || (now.wd === "Sun" && now.h >= 7);
  // Bu haftanın sayısı eski (bölümsüz) biçimdeyse yeni yapıyla yeniden hazırlanır
  if (list[0]?.date === now.date && !list[0].bolumler) list = list.slice(1);
  if (!due || list.some(b => b.date === now.date) || !key) return { list, made: null };

  // A) Türkiye ve dünya: son 7 günün detay sayfaları ve günlük gündemleri
  const since = Date.now() - 7 * 864e5, seen = new Set(), cand = [];
  for (const [k, d] of Object.entries(detailPages || {})) {
    if (new Date(d.at).getTime() < since || d.items.some(i => seen.has(i.u))) continue;
    d.items.forEach(i => seen.add(i.u));
    cand.push({ t: d.t, g: d.g, hl: d.hl || [], n: d.items.length, cat: d.cat || "", items: d.items, key: k });
  }
  for (const a of archive || []) for (const x of a.top) { if (new Date(a.date).getTime() < since - 864e5 || seen.has(x.u)) continue; seen.add(x.u); cand.push({ t: x.t, g: x.g, hl: [], n: x.n, items: [{ t: x.t, u: x.u, s: x.s }] }); }
  cand.sort((a, b) => b.n - a.n);
  const top = cand.slice(0, 40);
  // B) Dünya teknoloji, yapay zekâ, bilim
  const ranked = rankWorld((intl?.items || []).filter(i => new Date(i.d).getTime() >= since));
  const wtop = [...pickTop(ranked, ["teknoloji"], 22), ...pickTop(ranked, ["yapayzeka"], 22), ...pickTop(ranked, ["bilim", "saglik"], 18)];
  if (top.length < 10) { log("  ✗ bülten → yeterli olay yok"); return { list, made: null }; }
  // Dünya haberlerinde yalnızca başlık ve kısa özet yetersiz kalıyor: haber metninin başı da verilir
  if (articleText) { let k = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (k < wtop.length) { const it = wtop[k++]; try { const t = await articleText(it.u); if (t && t.length > 300) it.tx = t.slice(0, 1100); } catch {} } })); }
  try {
    usage.requests += 2;
    const bodyA = top.map((c, n) => `#${n + 1} [${c.n} kaynak${c.cat ? ", " + c.cat : ""}] ${c.t}\nÖzet: ${c.g || "-"}${c.hl.length ? "\nAyrıntı: " + c.hl.join(" / ") : ""}`).join("\n\n");
    const bodyB = wtop.map((c, n) => `#${n + 1} [${c.tur}, ${c.cov} yayın, ${c.s}] ${c.t}\n${c.sn}${c.tx ? "\nMetin: " + c.tx : ""}`).join("\n\n");
    const [ra, rb] = await Promise.all([
      callGeminiRaw(key, PROMPT_TR + "\n\n" + bodyA, STRONG, 6000).then(x => x.out[0] || {}),
      wtop.length >= 8 ? callGeminiRaw(key, PROMPT_WORLD + "\n\n" + bodyB, STRONG, 7000).then(x => x.out[0] || {}).catch(e => { log("  ✗ bülten dünya bölümü → " + e.message); return {}; }) : Promise.resolve({})
    ]);
    const fromTR = arr => (arr || []).map(m => { const cs = (m.nos || [m.no]).map(n => top[n - 1]).filter(Boolean); if (!cs.length || !m.baslik || !m.metin) return null;
      return { emoji: m.emoji || "•", baslik: m.baslik, metin: m.metin, kanca: m.kanca || "", n: cs[0].n, key: cs[0].key || null, kaynaklar: cs.flatMap(c => c.items).slice(0, 6).map(i => ({ s: i.s, u: i.u })) }; }).filter(Boolean);
    const fromW = arr => (arr || []).map(m => { const cs = (m.nos || []).map(n => wtop[n - 1]).filter(Boolean); if (!cs.length || !m.baslik || !m.metin) return null;
      return { emoji: m.emoji || "•", baslik: m.baslik, metin: m.metin, kanca: m.kanca || "", n: cs.length, dis: true, kaynaklar: cs.filter((i, k) => cs.findIndex(x => x.s === i.s) === k).slice(0, 4).map(i => ({ ad: i.s, u: i.u })) }; }).filter(Boolean);
    const bolumler = [
      { id: "turkiye", emoji: "🇹🇷", ad: "Türkiye Gündemi", maddeler: fromTR(ra.turkiye) },
      { id: "dunya", emoji: "🌍", ad: "Dünya Gündemi", maddeler: fromTR(ra.dunya) },
      { id: "teknoloji", emoji: "💻", ad: "Teknoloji", maddeler: fromW(rb.teknoloji) },
      { id: "yapayzeka", emoji: "🤖", ad: "Yapay Zekâ Gündemi", maddeler: fromW(rb.yapayzeka) },
      { id: "bilim", emoji: "🔬", ad: "Bilim ve Sağlık", maddeler: fromW(rb.bilim) }
    ].filter(b => b.maddeler.length);
    if (bolumler.reduce((a, b) => a + b.maddeler.length, 0) < 5) throw new Error("eksik madde");
    // Üst satır: her bölümün ilk maddesinin kancası
    const satir = bolumler.map(b => b.maddeler[0].kanca || (b.maddeler[0].emoji + " " + b.maddeler[0].baslik)).slice(0, 5);
    const end = new Date(now.date + "T12:00:00+03:00"), start = new Date(end.getTime() - 6 * 864e5);
    const n = (list[0]?.n || 0) + 1;
    const made = { n, date: now.date, aralik: [start.toISOString().slice(0, 10), now.date], giris: ra.giris || "", satir, bolumler,
      maddeler: bolumler.flatMap(b => b.maddeler),                     // eski görünümlerle uyum
      rakam: ra.rakam && top[ra.rakam.no - 1] ? { sayi: ra.rakam.sayi, aciklama: ra.rakam.aciklama, key: top[ra.rakam.no - 1].key || null, u: top[ra.rakam.no - 1].items[0].u } : null };
    log(`Bülten: Harman Haftası ${n} hazırlandı (${bolumler.map(b => b.ad + " " + b.maddeler.length).join(", ")}).`);
    return { list: [made, ...list].slice(0, 60), made };
  } catch (e) { log("  ✗ bülten → " + e.message); return { list, made: null }; }
}
