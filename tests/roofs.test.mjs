import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { inRing, plane } from "../src/core/projection.js";
import { roofLayout } from "../src/render/roofs.js";

const read = (name) =>
  JSON.parse(gunzipSync(readFileSync(new URL("../tools/centro/" + name + ".json.gz", import.meta.url))));
const rectangle = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

test("el suplemento cierra la manzana de Plaza Universidad y conserva el patio interior", () => {
  const extra = read("complemento");
  const at = (x, y) =>
    extra.filter(([[outer], holes]) => inRing(x, y, outer) && !holes.some((r) => inRing(x, y, r)));
  for (const p of [
    [-527, -65],
    [-523, -80],
    [-525, -96],
  ])
    assert.equal(at(...p).length, 1);
  assert.equal(at(-524, -90).length, 0);
  assert.equal(at(-417, -63).length, 0);
  assert.equal(at(209, 10).length, 0);
  assert.equal(at(224, -22).length, 0); // Plaza Tapatía
  assert.equal(at(-540.2, -154).length, 0); // Acceso de la Línea 2
});

test("la oclusión incluye las huellas recuperadas de Plaza Universidad", () => {
  const depth = gunzipSync(
    readFileSync(new URL("../zones/centro-historico/mosaicos/profundidad.bin", import.meta.url)),
  );
  for (const p of [
    [-527, -65],
    [-523, -80],
    [-525, -96],
  ]) {
    const [x, y] = plane(p, 3);
    const offset = Math.round((y + 980) * 1.5) * 5040 + Math.round((x + 1620) * 1.5);
    assert.ok(depth[offset] > 7);
  }
});

test("las dos torres de la captura llevan equipos estables en azoteas de más de 24 m", () => {
  const towers = read("geometria").buildings.filter(
    ([[outer], , h]) => h >= 24 && (inRing(-590, -150, outer) || inRing(-495, -65, outer)),
  );
  assert.equal(towers.length, 2);
  for (const [outer, inner, h, seed] of towers) {
    const rings = [...outer, ...inner];
    const { fixtures } = roofLayout(rings, h, seed);
    assert.ok(fixtures.length >= 2);
    assert.deepEqual(roofLayout(rings, h, seed).fixtures, fixtures);
  }
});

test("los equipos caben enteros sobre la losa incluso con entrantes y patios", () => {
  const ring = [
    [0, 0],
    [40, 0],
    [40, 8],
    [23, 8],
    [23, 34],
    [0, 34],
    [0, 0],
  ];
  const hole = rectangle(6, 4, 10, 19);
  for (let i = 0; i < 50; i++) {
    const { fixtures } = roofLayout([ring, hole], 38, i);
    assert.ok(fixtures.length);
    for (const {
      point: [x, y],
      radius,
    } of fixtures) {
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 16;
        const u = x + radius * Math.cos(a),
          v = y + radius * Math.sin(a);
        assert.ok(inRing(u, v, ring) && !inRing(u, v, hole));
      }
    }
  }
  assert.deepEqual(roofLayout([rectangle(0, 0, 80, 1)], 30, 22).fixtures, []);
});
