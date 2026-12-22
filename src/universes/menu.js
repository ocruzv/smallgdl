import { worlds, districts } from "./model.js";
import { locals } from "./life.js";
const symbols = {
  share:
    '<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.7l7.4-4.3M8.3 13.3l7.4 4.3"/>',
  seed: '<g transform="rotate(-12 12 12)"><rect x="4" y="4" width="16" height="16" rx="3"/><path stroke-width="3" d="M8 8h0m4 4h0m4 4h0M8 16h0m8-8h0"/></g>',
  location:
    '<circle cx="12" cy="12" r="8"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/><circle cx="12" cy="12" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  pin: '<path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Z"/><circle cx="12" cy="9" r="2.5"/>',
  arrow: '<path d="m10 5-7 7 7 7M4 12h17"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  sprout: '<path d="M12 21v-8Q12 4 22 4q0 11-10 10M12 16Q12 7 2 8q0 9 10 8"/>',
};
const icon = (name) =>
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  symbols[name] +
  "</svg>";
const button = (id, content, title = id, more = "") =>
  '<button type="button" data-do="' +
  id +
  '" aria-label="' +
  title +
  '" title="' +
  title +
  '" ' +
  more +
  ">" +
  content +
  "</button>";
const list = (data, action) =>
  Object.entries(data)
    .map(([id, [name, , desc]]) =>
      button(action + ":" + id, "<b>" + name + "</b><small>" + desc + "</small>", name),
    )
    .join("");
const panel = (id, name, content) =>
  '<section id="u-' +
  id +
  '" class="u-panel u-paper" aria-label="' +
  name +
  '" hidden><header><h2>' +
  name +
  "</h2>" +
  button("hide", "×", "Cerrar") +
  "</header>" +
  content +
  "</section>";
export function markup(secret) {
  const choices = Object.fromEntries(
    Object.entries(worlds)
      .filter(([key]) => secret || key !== "luna")
      .map(([key, [name, desc]]) => [key, [name, 0, desc]]),
  );
  return `<style></style>
 <div class="u-view" tabindex="0" aria-label="Ciudad alternativa. Mueve con las flechas, acerca con + y aleja con −.">
 <canvas class="u-city"></canvas><canvas class="u-motion"></canvas><canvas class="u-people"></canvas>
 </div>
 <div class="u-top">
  <div class="u-paper u-title">
   ${button("exit", icon("arrow") + "<span>Guadalajara real</span>", "Volver a Guadalajara real")}
   ${button("worlds", "<span><small>Universos alternativos</small><strong></strong></span>" + icon("down"), "Cambiar universo")}
  </div>
  <div class="u-actions u-paper">
   ${button("places", icon("pin") + "<span></span>", "Ir a un barrio")}
   ${button("clock", icon("clock") + "<span></span>", "Hora y clima")}
   ${button("share", icon("share"), "Compartir universo")}
  </div>
 </div>
 <div class="u-bottom">
   <nav class="u-paper" aria-label="Explorar">${button("garden", icon("sprout") + " Mi barrio", "Mi barrio")}${button("people", "Vecinos", "Vecinos")}${button("secrets", "Guiños", "Guiños")}</nav>
   <div class="u-paper u-controls">
    <label>Semilla<input id="u-seed" aria-label="Semilla" type="number" inputmode="numeric" min="0" max="999999"></label>
    ${button("dice", icon("seed"), "Otra semilla")}
    ${button("grow", "Ver crecer", "Ver crecer")}
    <input type="range" min="0" max="100" id="u-progress" aria-label="Crecimiento de la ciudad"><output for="u-progress"></output>
   </div>
 </div>
 <div class="u-paper u-zoom">${button("plus", "+", "Acercar")}${button("minus", "−", "Alejar")}${button("fit", icon("location"), "Vista inicial del universo")}</div>
 <div class="u-msg" role="status" hidden></div>
 <div class="u-paper u-follow" hidden><span></span>${button("stop", "×", "Dejar de seguir")}</div>
 <div class="u-paper u-tool" hidden><span></span>${button("cancel", "×", "Cancelar")}</div>
 <input class="u-paper u-link" readonly hidden aria-label="Enlace al universo">
 ${panel("worlds", "Elige tu Guadalajara", '<div class="u-grid">' + list(choices, "world") + "</div><p>Son ciudades imaginarias. Puedes volver al mapa real cuando quieras.</p>")}
 ${panel("places", "Saltar a un barrio", list(districts, "area") + "<p>En la ciudad infinita, los barrios también son inventados.</p>")}
 ${panel(
   "clock",
   "Un día tapatío",
   `
 <div class="u-row">${button("play", "Pausar", "Movimiento")}${button("speed", "1×", "Velocidad del reloj")}<b id="u-time"></b></div>
 <input type="range" min="0" max="1439" id="u-min" aria-label="Minuto del día">
 <div class="u-row">${button("day", "Día", "Día")}${button("night", "Noche", "Noche")}${button("rain", "Lluvia", "Lluvia")}</div>
 ${button("sound", "Activar sonido", "Sonido")}
 <p>Al caer la tarde se encienden las ventanas y los vecinos vuelven a casa.</p>`,
 )}
 ${panel(
   "people",
   "Un día en la calle",
   `<p>Toca a un peatón para acompañarlo o elige a alguien. Arrastra el mapa para dejar de seguirlo.</p>
 ${locals.map((p, i) => button("follow:" + i, "<b>" + p.name + "</b><small>" + p.job + " · " + p.start + ":00 a " + p.end + ":00</small>", p.name)).join("")}
 ${button("gas", "Seguir al camión del gas", "Seguir al camión del gas")}
 ${button("ride", "Subir al tranvía", "Subir al transporte")}`,
 )}
 ${panel(
   "garden",
   "Mi barrio",
   `<p>Deja tu huella en este universo y esta semilla.</p>
 ${button("tree", "Plantar una jacaranda", "Plantar una jacaranda")}
 ${button("bike", "Estacionar mi bici", "Estacionar mi bici")}
 ${button("roof", "Decorar una azotea", "Decorar una azotea")}
 ${button("dog", "Adoptar a Birote", "Birote")}
 ${button("memory", "Ir a mi última parada", "Ir a mi última parada")}
 <p id="u-saved"></p>`,
 )}
 ${panel(
   "secrets",
   "Pistas tapatías",
   `
 ${button("hunt", "Buscar las siete tortas", "Buscar tortas")}
 ${button("music", "Mariachi en la plaza · 18:00", "Mariachi en la plaza")}
 ${button("game", "Salida del Jalisco · 21:00", "Salida del estadio Jalisco")}
 ${button("ghost", "Panteón de Belén · 00:00", "Fantasmas del Panteón de Belén")}
 <p>Toca un tinaco, enciende un edificio de noche o espera en una esquina. Mueve rápido el mapa de lado a lado con el sonido activo.</p>
 <p>En el mapa real busca «ya merito», anima tres veces a la Minerva o toca las campanas de la Catedral en este orden. Grave, aguda, aguda, grave.</p>`,
 )}
 `;
}
