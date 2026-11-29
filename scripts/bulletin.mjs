// Pazar bülteni: "Harman Haftası". Her pazar 07.00’den sonra bir kez, haftanın en çok kaynağın verdiği olaylarından
// seçilmiş, her biri kısa bir "ne oldu, neden önemli" yazısıyla bir sayı hazırlar (Gemini, güçlü model).
// Kendi tarafsız sesimizle yazılır; her madde sitedeki karşılaştırma sayfasına ve kaynaklara bağlanır.
const trNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", weekday: "short", hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(x => [x.type, x.value])); return { wd: p.weekday, h: +p.hour, date: `${p.year}-${p.month}-${p.day}` }; };
const STRONG = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
const PROMPT = `Sen "Harman Haftası" adlı haftalık Türkçe haber bülteninin editörüsün. Bülten her pazar sabahı yayımlanır; okur haftayı on dakikada yakalamak ister.
Aşağıda bu haftanın en çok kaynağın verdiği olayları numaralı olarak var (başlık, kaç kaynak, özet). Bunlardan bülteni hazırla:
1) "maddeler": 7 madde seç. Farklı alanlardan olsun: Türkiye gündemi, dünya, ekonomi, bilim/teknoloji/yapay zekâ, toplum/spor. Aynı olayı iki kez seçme.
   Her madde: {"no": olay numarası, "emoji": tek emoji, "baslik": en fazla 8 kelime, "metin": 2-3 cümle}. Metin önce ne olduğunu, sonra neden önemli olduğunu ya da sonraki adımı anlatsın.
2) "rakam": haftanın dikkat çeken bir sayısı: {"no": olay numarası, "sayi": "…", "aciklama": tek cümle}. Sayı mutlaka verilen özetlerde geçmeli.
3) "giris": bültenin açılışı, 2 cümle, haftanın genel havasını anlatan; abartısız.
Kurallar: Yalnızca verilen bilgileri kullan; yeni bilgi, rakam ya da tahmin ekleme. Tarafsız ol; taraf tutan sıfat ve yorum kullanma. Siyasi olaylarda kimin ne dediğini aktar, kimin haklı olduğunu söyleme. Ölüm ve şiddet haberlerini sansasyonsuz yaz.
Yalnızca şu biçimde JSON dizi döndür (tek elemanlı): [{"giris":"…","maddeler":[…],"rakam":{…}}]
Maddeleri önem sırasına göre diz; ilk beşi bültenin üst satırında görünecek.`;

export async function weeklyBulletin({ prev, archive, detailPages, key, usage, callGeminiRaw, force, log = console.log }) {
  const list = prev?.list || [];
  const now = trNow();
  const due = force || (now.wd === "Sun" && now.h >= 7);
  if (!due || list.some(b => b.date === now.date) || !key) return { list, made: null };
  // Haftanın adayları: son 7 günün günlük gündemleri ve detay sayfaları; kaynak sayısına göre
  const since = Date.now() - 7 * 864e5, seen = new Set(), cand = [];
  for (const d of Object.values(detailPages || {})) {
    if (new Date(d.at).getTime() < since || d.items.some(i => seen.has(i.u))) continue;
    d.items.forEach(i => seen.add(i.u));
    cand.push({ t: d.t, g: d.g, hl: d.hl || [], n: d.items.length, cat: d.cat || "", items: d.items, key: Object.entries(detailPages).find(([, v]) => v === d)?.[0] });
  }
  for (const a of archive || []) for (const x of a.top) { if (new Date(a.date).getTime() < since - 864e5 || seen.has(x.u)) continue; seen.add(x.u); cand.push({ t: x.t, g: x.g, hl: [], n: x.n, items: [{ t: x.t, u: x.u, s: x.s }] }); }
  cand.sort((a, b) => b.n - a.n);
  const top = cand.slice(0, 40);
  if (top.length < 10) { log("  ✗ bülten → yeterli olay yok"); return { list, made: null }; }
  const body = top.map((c, n) => `#${n + 1} [${c.n} kaynak${c.cat ? ", " + c.cat : ""}] ${c.t}\nÖzet: ${c.g || "-"}${c.hl.length ? "\nAyrıntı: " + c.hl.join(" / ") : ""}`).join("\n\n");
  try {
    usage.requests++;
    const { out } = await callGeminiRaw(key, PROMPT + "\n\n" + body, STRONG);
    const r = out[0] || {};
    const items = (r.maddeler || []).map(m => ({ ...m, c: top[m.no - 1] })).filter(m => m.c && m.baslik && m.metin).slice(0, 8);
    if (items.length < 5) throw new Error("eksik madde");
    const n = (list[0]?.n || 0) + 1;
    const made = {
      n, date: now.date, giris: r.giris || "", satir: items.slice(0, 5).map(m => (m.emoji || "•") + " " + m.baslik),     // üst satır doğrudan maddelerden
      maddeler: items.map(m => ({ emoji: m.emoji || "•", baslik: m.baslik, metin: m.metin, n: m.c.n, key: m.c.key || null, kaynaklar: m.c.items.slice(0, 8).map(i => ({ s: i.s, u: i.u })) })),
      rakam: r.rakam && top[r.rakam.no - 1] ? { sayi: r.rakam.sayi, aciklama: r.rakam.aciklama, key: top[r.rakam.no - 1].key || null, u: top[r.rakam.no - 1].items[0].u } : null
    };
    log(`Bülten: Harman Haftası ${n} hazırlandı (${made.maddeler.length} madde).`);
    return { list: [made, ...list].slice(0, 60), made };
  } catch (e) { log("  ✗ bülten → " + e.message); return { list, made: null }; }
}
