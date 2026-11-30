import { scene } from "../core/viewport.js";

const places = {
  cathedral: {
    name: "Catedral de Guadalajara",
    short: "Catedral",
    icon: "church",
    base: 19,
    top: 72,
    relief: 1.6,
    palette: ["#f6ddb3", "#e2ba86", "#b58758"],
    featured: true,
    note: "Entre la Plaza de Armas y la Plaza de la Liberación",
  },
  theatre: {
    name: "Teatro Degollado",
    short: "Teatro Degollado",
    icon: "cabanas",
    base: 17,
    top: 28,
    relief: 1.68,
    palette: ["#eeeadb", "#d7c9ad", "#a79679"],
    featured: true,
    note: "Pórtico neoclásico frente a la Plaza de la Liberación",
  },
  government: {
    name: "Palacio de Gobierno de Jalisco",
    short: "Palacio de Gobierno",
    icon: "cabanas",
    base: 17,
    top: 27,
    relief: 1.61,
    palette: ["#e7b889", "#d6aa82", "#a47b60"],
    featured: true,
    note: "Fachada de cantera y reloj frente a la Plaza de Armas",
  },
  cabanas: {
    name: "Hospicio Cabañas",
    short: "Hospicio Cabañas",
    icon: "cabanas",
    base: 10,
    top: 36,
    relief: 1.49,
    palette: ["#e3c99c", "#c3a781", "#a08668"],
    featured: true,
    note: "Claustros y cúpula al oriente de la Plaza Tapatía",
  },
  cityHall: {
    name: "Palacio Municipal de Guadalajara",
    short: "Palacio Municipal",
    icon: "cabanas",
    base: 16,
    top: 23,
    relief: 1.51,
    palette: ["#e3cfad", "#cdb090", "#a08670"],
    note: "Portales de cantera junto a Plaza Guadalajara",
  },
  market: {
    name: "Mercado San Juan de Dios",
    short: "Mercado Libertad",
    icon: "market",
    base: 14,
    top: 19,
    relief: 1.18,
    palette: ["#d4856a", "#dbb290", "#af7e63"],
    note: "También conocido como Mercado Libertad",
  },
};

export function initCatalogState() {
  for (const [key, s] of Object.entries(scene.neighborhoods)) {
    places[key] = {
      ...s,
      short: s.name,
      icon: "pin",
      top: 3,
      relief: 1,
      neighborhood: true,
    };
  }
  for (const [key, p] of Object.entries(scene.metroPlaces)) {
    places[key] = {
      ...p,
      short:
        p.short ||
        {
          charros: "Estadio Charros",
          velodromo: "Velódromo Panamericano",
          "heroes-ferrocarrileros": "Héroes Ferrocarrileros",
          "glorieta-colon": "Glorieta Colón",
          martires: "Santuario de los Mártires",
          musa: "MUSA",
          biblioteca: "Biblioteca Juan José Arreola",
          conjunto: "Conjunto Santander",
          provincia: "Hermosa Provincia",
          soledad: "Santuario de la Soledad",
          toros: "Nuevo Progreso",
        }[key] ||
        p.name,
      relief: 1,
      regional: true,
    };
  }
  for (const [key, place] of Object.entries(places)) {
    place.point = place.point || scene.landmarks[key];
    place.height = place.top * place.relief;
  }

  // Elevation samples use the same east/north metre grid as buildings and routes.
}

export { places };
