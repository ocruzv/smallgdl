// The standalone export resolves bytes on first use. Hosted builds keep their ordinary HTTP cache.
const embedded = document.documentElement.hasAttribute("data-embedded");
const urls = new Map();
const mime = {
  js: "text/javascript",
  avif: "image/avif",
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  woff2: "font/woff2",
  bin: "application/octet-stream",
};
export function resourceURL(url) {
  if (!embedded || !url.startsWith("./atlas/")) return url;
  const name = url.slice(8);
  if (urls.has(name)) return urls.get(name);
  const element = document.getElementById("asset-" + name);
  if (!element) throw Error("Recurso ausente en el archivo portátil: " + name);
  const bytes = Uint8Array.from(atob(element.textContent), (char) => char.charCodeAt(0));
  const blob = URL.createObjectURL(
    new Blob([bytes], { type: mime[name.split(".").at(-1)] || "application/octet-stream" }),
  );
  urls.set(name, blob);
  element.remove();
  return blob;
}

export async function readManifest(url) {
  const response = await fetch(resourceURL(url));
  if (!response.ok) throw Error("No se pudo leer " + url);
  return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
}
