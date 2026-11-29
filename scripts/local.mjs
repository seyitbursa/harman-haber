// Şehrim için yerel gazeteler ve MGM meteorolojik uyarıları
const PLAKA = {"Adana":1,"Adıyaman":2,"Afyonkarahisar":3,"Ağrı":4,"Amasya":5,"Ankara":6,"Antalya":7,"Artvin":8,"Aydın":9,"Balıkesir":10,"Bilecik":11,"Bingöl":12,"Bitlis":13,"Bolu":14,"Burdur":15,"Bursa":16,"Çanakkale":17,"Çankırı":18,"Çorum":19,"Denizli":20,"Diyarbakır":21,"Edirne":22,"Elazığ":23,"Erzincan":24,"Erzurum":25,"Eskişehir":26,"Gaziantep":27,"Giresun":28,"Gümüşhane":29,"Hakkari":30,"Hatay":31,"Isparta":32,"Mersin":33,"İstanbul":34,"İzmir":35,"Kars":36,"Kastamonu":37,"Kayseri":38,"Kırklareli":39,"Kırşehir":40,"Kocaeli":41,"Konya":42,"Kütahya":43,"Malatya":44,"Manisa":45,"Kahramanmaraş":46,"Mardin":47,"Muğla":48,"Muş":49,"Nevşehir":50,"Niğde":51,"Ordu":52,"Rize":53,"Sakarya":54,"Samsun":55,"Siirt":56,"Sinop":57,"Sivas":58,"Tekirdağ":59,"Tokat":60,"Trabzon":61,"Tunceli":62,"Şanlıurfa":63,"Uşak":64,"Van":65,"Yozgat":66,"Zonguldak":67,"Aksaray":68,"Bayburt":69,"Karaman":70,"Kırıkkale":71,"Batman":72,"Şırnak":73,"Bartın":74,"Ardahan":75,"Iğdır":76,"Yalova":77,"Karabük":78,"Kilis":79,"Osmaniye":80,"Düzce":81};
export { PLAKA };
const W = { rain: "yağış", snow: "kar", wind: "rüzgâr", storm: "fırtına", thunderstorm: "gök gürültülü sağanak", fog: "sis", cold: "soğuk", hot: "sıcak", ice: "buzlanma", dust: "toz taşınımı", avalanche: "çığ" };
export async function mgmWarnings(log = console.log) {
  const out = {};
  for (const [gun, path] of [["bugün", "today"], ["yarın", "tomorrow"]]) {
    try {
      const r = await fetch("https://servis.mgm.gov.tr/web/meteoalarm/" + path, { headers: { Origin: "https://www.mgm.gov.tr", "User-Agent": "Mozilla/5.0 (HarmanHaber)" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      for (const a of await r.json()) for (const lv of ["red", "orange", "yellow"]) {
        const towns = a.towns?.[lv] || []; if (!towns.length) continue;
        const plates = [...new Set(towns.map(t => +String(t).slice(1, 3)))];
        const w = (a.weather?.[lv] || []).map(x => W[x] || x);
        for (const p of plates) { (out[p] = out[p] || []); if (!out[p].some(x => x.gun === gun && x.lv === lv && x.t === a.text?.[lv])) out[p].push({ gun, lv: { red: "kırmızı", orange: "turuncu", yellow: "sarı" }[lv], w, t: (a.text?.[lv] || "").slice(0, 400), b: a.begin, e: a.end }); }
      }
    } catch (e) { log("  ✗ MGM uyarıları (" + gun + ") → " + e.message); }
  }
  log(`Meteorolojik uyarı: ${Object.keys(out).length} ilde.`);
  return out;
}
export async function localNews({ feeds, parser, log = console.log }) {
  const by = {};
  await Promise.all((feeds || []).map(async f => {
    try { const feed = await parser.parseURL(f.url);
      for (const it of (feed.items || []).slice(0, 25)) { const d = it.isoDate || it.pubDate; if (!d || Date.now() - new Date(d) > 48 * 3600e3) continue;
        const img = it.enclosure?.url || (it["media:content"]?.$?.url) || null;
        (by[f.city] = by[f.city] || []).push({ t: (it.title || "").trim(), u: it.link, s: f.source, d: new Date(d).toISOString(), img }); }
    } catch (e) { log("  ✗ yerel " + f.source + " → " + e.message); }
  }));
  for (const c of Object.keys(by)) by[c] = by[c].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20);
  return by;
}
