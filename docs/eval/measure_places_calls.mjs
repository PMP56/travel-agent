// Counts the real Wikipedia calls one Places lookup makes. No model calls.
// Usage: node measure_places_calls.mjs <bundled places.js>
//   npx esbuild worker/src/tools/places.ts --bundle --format=esm --outfile=/tmp/places.mjs
const { findNotablePlaces, radiusForPopulation } = await import(process.argv[2]);
const CITIES = [
  ["Lisbon", 38.7251, -9.1498, 517802], ["Kyoto", 35.0211, 135.7538, 1463723],
  ["Paris", 48.8534, 2.3488, 2138551], ["Mexico City", 19.4285, -99.1277, 12294193],
  ["Florence", 43.7793, 11.2463, 349296], ["Bangkok", 13.754, 100.5014, 5104476],
  ["Santorini", 36.4072, 25.4567, 1857], ["El Calafate", -50.3408, -72.2768, 8000],
];
const realFetch = globalThis.fetch;
const out = [];
for (const [name, lat, lon, pop] of CITIES) {
  let calls = 0;
  globalThis.fetch = (...a) => { calls++; return realFetch(...a); };
  const t = Date.now();
  let places = [], error = null;
  try {
    places = await findNotablePlaces(lat, lon, { limit: 30, destinationName: name, radiusM: radiusForPopulation(pop) });
  } catch (e) { error = String(e); }
  const first = calls;
  await findNotablePlaces(lat, lon, { limit: 30, destinationName: name, radiusM: radiusForPopulation(pop) }).catch(() => {});
  out.push({ name, calls: first, repeatCalls: calls - first, ms: Date.now() - t, places: places.length, error, top: places.map((p) => p.title) });
  await new Promise((r) => setTimeout(r, 3000));
}
console.log(JSON.stringify({ ranAt: new Date().toISOString(), out }, null, 1));
