import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { bookCard, parseDR, parseKitapyurdu, weeklyBooks, weekOf } from "./books.mjs";

const seed = JSON.parse(await readFile(new URL("../data/books-seed.json", import.meta.url)));
assert.equal(weekOf(new Date("2026-12-20T20:59:59Z")), "2026-12-14");
assert.equal(weekOf(new Date("2026-12-20T21:00:00Z")), "2026-12-21");
const now = new Date("2026-12-20T15:00:00Z");
const card = bookCard(seed, now);
assert.equal(card.items.length, 5);
assert.equal(card.sources.length, 2);
assert.equal(card.items[0].ranks.length, 2);
assert.ok(card.items.every(b => b.ranks.every(r => r.movement === null)));
assert.throws(() => parseKitapyurdu("<html>Eksik</html>"), /İlk 20/);
assert.throws(() => parseDR({IsSuccess:false}), /verisi yok/);

const dec28 = new Date("2026-12-28T07:00:00Z");
const prev = structuredClone(seed);
for (const v of Object.values(prev)) Object.assign(v.current,{week:"2026-12-21",observedAt:"2026-12-21T07:00:00Z"});
const update = await weeklyBooks({previous:prev,now:dec28,load:async v => {
  if(v.id==="dr") return []; // broken upstream must not carry stale ranks into current week's card
  const rows=structuredClone(prev[v.id].current.rows);
  [rows[0].rank, rows[1].rank] = [2,1];
  rows[2].id = "new-product";
  rows[2].title = "Yeni Kitap Örneği";
  return rows;
}});
assert.deepEqual(update.card.sources.map(s=>s.id),["kitapyurdu"]);
assert.equal(update.card.items[0].ranks[0].movement,1);
assert.equal(update.card.items[2].ranks[0].movement,"new");
assert.equal(update.state.dr.current.week,"2026-12-21");
const cached = await weeklyBooks({previous:update.state,now:new Date("2026-12-28T10:00:00Z"),load:async()=>{assert.fail("aynı hafta tekrar çekildi")}});
assert.deepEqual(cached,update);
const stale = bookCard(seed,new Date("2026-12-21T07:00:00Z"));
assert.equal(stale.stale,true);
assert.equal(bookCard(seed,dec28),null);
console.log("  ✓ Kitap Gündemi: haftalık sınır, iki kaynak, değişim, bozuk ve eski veri");
