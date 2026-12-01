// Group the numeric street and vegetation data by 2.048 km squares. Geometry and image URLs
// stay in the small atlas index, so browsing and the portable export can discover every asset.
export async function splitSpatialGroups(scene, metro, writeGroup) {
  const groups = new Map();
  function add(key, field, value) {
    const [i, j] = key.split("_").map(Number);
    const groupKey = Math.floor(i / 4) + "_" + Math.floor(j / 4);
    if (!groups.has(groupKey)) groups.set(groupKey, {});
    const cells = groups.get(groupKey);
    (cells[key] ??= {})[field] = value;
  }
  for (const [key, row] of Object.entries(metro.cells)) {
    if (row[3]?.length) add(key, "trees", row[3]);
    row.length = Math.min(row.length, 3);
  }
  for (const [key, runs] of Object.entries(metro.cars)) add(key, "cars", runs);
  for (const [key, edge] of Object.entries(scene.civic.edge)) add(key, "edge", edge);
  delete metro.cars;
  delete scene.civic.edge;
  metro.groups = Object.fromEntries(
    await Promise.all([...groups].map(async ([key, cells]) => [key, await writeGroup(cells)])),
  );
}
