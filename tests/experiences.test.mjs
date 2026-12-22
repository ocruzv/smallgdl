import test from "node:test";
import assert from "node:assert/strict";
import { cityTime, eventsAt, asClock, readNumber } from "../src/experiences/calendar.js";
import { stories, secrets, placesWithStories, fold } from "../src/experiences/catalog.js";
import { plane, visibleGround } from "../src/core/projection.js";

test("el calendario usa la fecha local de Guadalajara incluso al cambiar de año", () => {
  const at = (utc) => cityTime(new Date(utc));
  const local = at("2027-01-01T05:59:00Z");
  assert.deepEqual(local, { year: 2026, month: 12, day: 31, weekday: 4, minutes: 1439 });
  assert.equal(asClock(local.minutes), "23:59");
  assert.ok(eventsAt(local).has("navidad"));
  const midnight = at("2027-01-01T06:00:00Z");
  assert.equal(asClock(midnight.minutes), "00:00");
  assert.deepEqual([...eventsAt(midnight)], ["madrugada"]);
});
test("los guiños de fecha y de fin de semana empiezan y terminan a su hora", () => {
  const active = (iso, id) => eventsAt(cityTime(Date.parse(iso + "-06:00"))).has(id);
  assert.ok(active("2026-12-05T10:00", "tianguis"));
  assert.ok(!active("2026-12-06T07:59", "via"));
  assert.ok(active("2026-12-06T08:00", "via"));
  assert.ok(!active("2026-12-06T14:00", "via"));
  assert.ok(active("2026-12-06T14:00", "pintores"));
  assert.ok(active("2026-10-12T09:30", "romeria"));
  assert.ok(!active("2026-10-13T09:30", "romeria"));
  assert.ok(active("2026-03-19T12:00", "jacarandas"));
  assert.ok(active("2026-11-28T14:30", "fil"));
  assert.ok(active("2026-12-06T14:30", "fil"));
  assert.ok(!active("2026-12-07T14:30", "fil"));
  assert.ok(!active("2027-11-28T14:30", "fil"));
});
test("los secretos toleran puntuación y acentos, y tienen destino", () => {
  assert.equal(secrets[fold(" ¿QUIÉN sabe? ")], "paseo");
  assert.equal(secrets[fold("¡Ya merito llego!")], "prisa");
  assert.equal(fold("Vía   RecreActiva"), "via recreactiva");
  for (const [q, id] of Object.entries(secrets)) {
    assert.equal(fold(q), q);
    assert.ok(Object.hasOwn(stories, id));
  }
  for (const [key, id] of placesWithStories) assert.equal(stories[id][0], key);
});
test("los enlaces ignoran valores de tiempo ausentes o fuera de rango", () => {
  for (const query of ["", "hora=", "hora=NaN", "hora=1440", "hora=-1", "hora=Infinity"])
    assert.equal(readNumber(new URLSearchParams(query), "hora", 0, 1439), null);
  assert.equal(readNumber(new URLSearchParams("hora=0"), "hora", 0, 1439), 0);
});
test("la cámara oblicua conserva los bloques visibles y descarta esquinas fuera de pantalla", () => {
  const cam = { x: 0, y: 0, z: 2 },
    view = [-900, -900, 900, 900];
  const seen = (i, j) => visibleGround(i, j, view, cam, 480, 320);
  assert.equal(seen(1, 1), false);
  assert.equal(seen(-2, 1), false);
  for (const x of [-125, -2, 80])
    for (const y of [-78, 0, 104]) {
      const [u, v] = plane([x, y]);
      if (Math.abs(u) <= 120 && Math.abs(v) <= 80) assert.ok(seen(Math.floor(x / 512), Math.floor(y / 512)));
    }
});
