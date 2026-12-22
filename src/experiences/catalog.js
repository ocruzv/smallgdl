// Each entry has a stable share id, a geographic anchor and its own postcard.
export const stories = {
  campanas: [
    "cathedral",
    "El repique",
    "Toca las torres",
    "Las dos campanas tienen distintas voces. Prueba tres repiques.",
  ],
  festejo: [
    "minerva",
    "¡A la Minerva!",
    "Celebrar",
    "Dale tres toques a la Minerva para convocar a la afición.",
  ],
  estampida: [
    "glorieta-estampida",
    "Bronce al galope",
    "Soltar los caballos",
    "Catorce caballos dan la vuelta y vuelven al pedestal.",
  ],
  prisa: [
    "matute-remus",
    "Ya merito llego",
    "Tengo prisa",
    "López Mateos en hora pico. Cada toque manda más coches.",
  ],
  birria: [
    "nueve-esquinas",
    "Birria para dos",
    "Pedir birria",
    "Debajo de la mesa hay alguien esperando su taco.",
  ],
  mercado: [
    "santa-tere",
    "Buenos días, Santa Tere",
    "Abrir los puestos",
    "Se levantan los toldos. ¡Aguas con la caja de fruta!",
  ],
  pintores: ["chapalita", "Jardín del Arte", "Ver a los pintores", "Domingo de acuarelas en la glorieta."],
  ola: [
    "jalisco",
    "La ola del Jalisco",
    "Hacer la ola",
    "Las gradas se levantan por turnos. Toca la cancha para repetir.",
  ],
  partido: [
    "estadio-akron",
    "Último silbatazo",
    "Encender el estadio",
    "Luces, papelitos y una multitud camino a casa.",
  ],
  puente: [
    "matute-remus",
    "El puente de colores",
    "Cambiar las luces",
    "Elige un color para los tirantes del Matute Remus.",
  ],
  antenas: [
    "cerro-del-cuatro",
    "Radio Cuatro",
    "Escuchar la señal",
    "Las luces transmiten en Morse. Dos rayas y un punto para empezar.",
  ],
  tianguis: [
    "parque-revolucion",
    "Sábado de trueque",
    "Poner el tianguis",
    "Hay libros, ropa y cachivaches en el Parque Rojo.",
  ],
  jirafa: ["zoologico", "Cuello largo", "Buscar la jirafa", "Mira entre los árboles. A veces se escapa."],
  perro: [
    "nueve-esquinas",
    "El guía de cuatro patas",
    "Seguir al perro",
    "Sigue a Birote por tres rincones. Sabe un secreto.",
  ],
  jacarandas: [
    "cathedral",
    "Lluvia morada",
    "Ver las jacarandas",
    "Los pétalos se arremolinan al paso de las calandrias.",
  ],
  tormenta: [
    "matute-remus",
    "Nomás unas gotas",
    "Que llueva",
    "Simulación de tormenta. El paso a desnivel se volvió alberca.",
  ],
  via: [
    "parque-revolucion",
    "Domingo en bici",
    "Pedalear",
    "En este tramo de Juárez, hoy mandan las bicicletas.",
  ],
  romeria: [
    "basilica",
    "La Romería",
    "Recibir la Romería",
    "La comitiva llega al atrio de la Basílica de Zapopan.",
  ],
  fil: [
    "expo",
    "Nos vemos en la FIL",
    "Ir a la FIL",
    "A la salida de Expo Guadalajara hay más libros que manos.",
  ],
  navidad: [
    "cathedral",
    "Diciembre en el Centro",
    "Encender el árbol",
    "Una calandria de luces pasa junto al árbol de la plaza.",
  ],
  madrugada: [
    "cathedral",
    "Tacos de madrugada",
    "Desvelarse",
    "Quedan pocos coches y todavía hay tacos en el Centro.",
  ],
  torta: ["santa-tere", "Una bien bañada", "Pedir una torta", "Elige cuánta salsa lleva tu torta ahogada."],
  tejuino: [
    "nueve-esquinas",
    "¡Tejuino!",
    "Seguir el carrito",
    "Con sal, limón y nieve. El carrito da la vuelta a la fuente.",
  ],
  grabado: [
    "cathedral",
    "Guadalajara de tinta",
    "Ver el grabado",
    "Homenaje a 1542 sobre la ciudad actual. Grabado imaginario.",
  ],
  ovni: [
    "cerro-del-cuatro",
    "Vuelo GDL-42",
    "Buscar el ovni",
    "Un eco sobre el cerro. Toca el objeto en el cielo.",
  ],
  sf: [
    "matute-remus",
    "De puente a puente",
    "Ver el homenaje",
    "Un tranvía de San Francisco se perdió en el Matute. Con cariño para Ari Dutilh, creador de Small SF.",
  ],
  paseo: ["cathedral", "A donde caiga", "Subir a la calandria", "La calandria decide a qué barrio llevarte."],
};
export const placesWithStories = new Map(
  [
    "campanas",
    "festejo",
    "estampida",
    "birria",
    "mercado",
    "pintores",
    "ola",
    "partido",
    "puente",
    "antenas",
    "tianguis",
    "jirafa",
    "fil",
    "romeria",
  ].map((id) => [stories[id][0], id]),
);
export const secrets = {
  "torta ahogada": "torta",
  "sin chile": "torta",
  "ya merito": "prisa",
  "ya merito llego": "prisa",
  "tengo prisa": "prisa",
  "nomas van a caer unas gotas": "tormenta",
  lluvia: "tormenta",
  tejuino: "tejuino",
  "quien sabe": "paseo",
  1542: "grabado",
  ovni: "ovni",
  "small sf": "sf",
  birote: "perro",
  perrito: "perro",
  perro: "perro",
  campanas: "campanas",
  fil: "fil",
  romeria: "romeria",
  "via recreactiva": "via",
  jacarandas: "jacarandas",
  navidad: "navidad",
  madrugada: "madrugada",
  jirafa: "jirafa",
  birria: "birria",
  tianguis: "tianguis",
};
export const aliases = {
  market: "Mercado Libertad | San Juan de Dios | San Johnny",
  "nueve-esquinas": "Birria | Birrierías",
  expiatorio: "El Expiatorio",
  jalisco: "Atlas FC | Estadio del Atlas",
  americana: "Chapu | La Americana",
  "santa-tere": "Mercado Santa Tere | Santa Teresita",
  "parque-revolucion": "El Parque Rojo",
  "matute-remus": "Puente de los Arcos | López Mateos",
  cathedral: "La Catedral | Catedral de GDL",
};
export function fold(s) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
