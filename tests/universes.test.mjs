import test from "node:test";
import assert from "node:assert/strict";
import { activity, locals, passengers, transport } from "../src/universes/life.js";
import {
  block,
  design,
  district,
  districts,
  growth,
  worlds,
  parseScene,
  sceneHash,
  dayAt,
  treeAge,
  isNight,
} from "../src/universes/model.js";
import { memories, memoryKey, remember } from "../src/universes/memory.js";

test("los enlaces solo aceptan mundos, coordenadas, horas y semillas válidos", () => {
  const defaults = parseScene(new URLSearchParams());
  assert.deepEqual(
    parseScene(new URLSearchParams("universo=constructor&cam=3,Infinity,3&avance=999&semilla=-2&reloj=1453")),
    defaults,
  );
  for (const id of Object.keys(worlds)) {
    const input = { ...defaults, id, seed: 0, minutes: 0, progress: 0, rain: true };
    const link = sceneHash(input, { x: -234, y: 104, z: 3.41 });
    assert.deepEqual(parseScene(new URLSearchParams(link.slice(1))), { ...input, camera: [-234, 104, 3.41] });
  }
  assert.equal(parseScene(new URLSearchParams("universo=jardin&cam=12345,45,2")).camera, null);
  assert.ok(parseScene(new URLSearchParams("universo=infinita&cam=12345,45,2")).camera);
});
test("cada manzana infinita se regenera por coordenada y conserva los límites de la calle", () => {
  const one = block(-17, 4, 1542);
  block(3, 14, 7333);
  assert.deepEqual(one, block(-17, 4, 1542));
  assert.notDeepEqual(one, block(-17, 4, 1541));
  let count = 0;
  for (const i of [-40, -1, 0, 1, 40]) {
    for (const lot of block(i, 2, 419).plots) {
      count++;
      for (const [x, y] of lot.outer[0]) {
        assert.ok(x > i * 112 + 6 && x < (i + 1) * 112 - 6);
        assert.ok(y > 230 && y < 330);
      }
      for (const id of Object.keys(worlds)) {
        const designA = design(lot, { id, seed: 240 });
        assert.deepEqual(designA, design(lot, { id, seed: 240 }));
        assert.equal(growth(designA, 0), 0);
        assert.equal(growth(designA, 1), 1);
        assert.ok(growth(designA, 0.3) <= growth(designA, 0.6));
      }
    }
  }
  assert.ok(count > 0);
  for (const [id, [, p]] of Object.entries(districts)) assert.equal(district(p), id);
});
test("el reloj, la lluvia y la jornada cambian la vida de la misma persona", () => {
  const state = { minutes: 1160, rain: false, time: 0, saved: {} };
  assert.equal(activity(locals[3], state).action, "vende tacos al pastor");
  state.rain = true;
  assert.match(activity(locals[3], state).action, /refugia/);
  state.minutes = 10;
  assert.equal(activity(locals[3], state).action, "en casa");
  assert.ok(isNight(0));
  assert.equal(isNight(650), false);
  const roads = [{ a: [-26, 15], b: [29, 22], width: 5, walk: true }];
  assert.deepEqual(passengers(roads, 13), passengers(roads, 13));
  for (const id of ["rio", "tranvia", "futuro", "tianguis"]) {
    for (const time of [0, 10, 23, 65, 133]) {
      const { p, angle } = activity(transport(id), { ...state, id, time });
      assert.ok(p.every(Number.isFinite));
      assert.ok(Number.isFinite(angle));
      if (id === "tranvia") assert.ok(p[1] > 175 && p[0] < -195);
    }
  }
});
test("las jacarandas usan días civiles tapatíos y los recuerdos se aíslan por semilla", () => {
  const day = dayAt(new Date("2026-12-22T05:30:00Z"));
  assert.equal(dayAt(new Date("2026-12-22T06:01:00Z")), day + 1);
  assert.ok(treeAge(day, day) < treeAge(day, day + 15));
  assert.equal(treeAge(day, day + 30), treeAge(day, day + 63));
  const state = { id: "jardin", seed: 122 };
  remember(memoryKey(state), {
    dog: true,
    found: [1, 1, "2", 9],
    items: [null, { p: [1, 2], day, kind: "tree" }],
  });
  assert.equal(memories(state).items.length, 1);
  assert.deepEqual(memories(state).found, [1]);
  assert.equal(memories({ ...state, seed: 33 }).dog, false);
  assert.equal(memories({ ...state, id: "torres" }).dog, false);
});
