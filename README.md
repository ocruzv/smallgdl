# Small GDL

Atlas isométrico del área metropolitana de Guadalajara. Desde la Catedral se puede recorrer la ciudad a pie de mapa, seguir Mi Tren y Mi Macro, visitar campus y mercados, y acercarse a los cerros. El cliente dibuja la ciudad en Canvas 2D. El relieve usa WebGL 2 cuando está disponible y cuenta con una alternativa en Canvas. Los vehículos se animan en una superficie independiente.

Small GDL está inspirado en **Small SF**, el mapa de San Francisco de Ari Dutilh. Ver sus calles ilustradas en movimiento nos dio la idea de retratar Guadalajara cuadra por cuadra. [Visita Small SF](https://smallsf.com/)

El tejido metropolitano se puede explorar hasta 24 km de la Catedral. Las azoteas combinan las fotografías aéreas disponibles con pretiles, tinacos, tragaluces y cuartos de servicio ilustrados. Al acercarte, las rutas subterráneas quedan ocultas. En **Transporte** puedes abrir la red para seguirlas bajo la ciudad. En las vistas lejanas se usan mosaicos ya dibujados. El detalle de calles y edificios se descarga al visitar cada zona. [Fuentes del atlas](docs/FUENTES.md)

[Explorar el mapa de Guadalajara](https://smallgdl.omarcruz.dev/)

## Salir a jugar

En **Guiños** puedes cambiar la hora de Guadalajara, hacer llover, escuchar el mapa y abrir tus postales. Los sonidos se sintetizan en el navegador cuando los activas. El álbum se guarda en el dispositivo y funciona durante la sesión si el navegador bloquea el almacenamiento local.

Toca tres veces las torres de Catedral. Prueba después con la Minerva o busca `birria` y fíjate quién espera junto a la mesa. Hay 27 escenas. Algunas aparecen según el calendario local y también se pueden visitar desde **Guiños**. Para ver la traza cartográfica bajo las escenas pintadas, desactiva **Barrios ilustrados**.

**Compartir** copia un enlace al momento de la simulación. En **Lugares** puedes compartir cualquier vista, incluido el andén de una ruta. Con movimiento reducido el mapa comienza en pausa y cada guiño se muestra en un momento representativo. Usa **Reproducir** para animarlo.

## Universos alternativos

El planeta de la barra inferior abre **Universos**. También está en **Guiños**. El reloj del atlas se pausa durante la visita. **Guadalajara real** recupera el encuadre y el estado de reproducción anteriores.

- Pulsa el nombre de la ciudad para elegir entre diez mundos. Prueba el río, los tranvías, la ciudad jardín o Guadalajara 2077. Las campanas de la Catedral esconden un undécimo mundo.
- Cambia la semilla o tira el dado. **Ver crecer** anima la construcción durante doce segundos. La barra también permite recorrerla a mano. Los monumentos sirven de referencia desde el inicio.
- Toca el pin para viajar entre barrios. En **Guadalajara infinita** las coordenadas corresponden a calles inventadas. Los saltos de barrio llevan a interpretaciones de su estilo.
- El reloj cambia la luz, la lluvia, la velocidad y el sonido. Un día completo a 60× dura unos 24 segundos. En **Vecinos** puedes acompañar a alguien o abordar un vehículo. Arrastra el mapa para soltar la cámara.
- En **Mi barrio** puedes plantar una jacaranda, dejar una bicicleta, adornar azoteas o adoptar a Birote. Los recuerdos y la búsqueda de las siete tortas se guardan en el navegador por universo y semilla. Si el almacenamiento está bloqueado, duran hasta recargar la página.
- **Compartir** reproduce el mundo, la semilla, el avance, el encuadre, la hora y la lluvia. Los recuerdos personales quedan fuera del enlace.

Fuera de la ciudad infinita, las variantes reinterpretan las manzanas del atlas. Las alturas, los habitantes, el cauce del río, los horarios y la fundación de 1542 son imaginarios. El módulo, la geometría del Centro y sus ilustraciones se cargan al entrar. Se usa una superficie para los edificios y otra para el movimiento. Los peatones se dibujan por lotes con WebGL 2 o en Canvas 2D si el equipo lo necesita.

## Correr el proyecto

Se necesita Node.js 22.13 o posterior y npm. Desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abre la dirección que imprima la terminal (por defecto, `http://127.0.0.1:5173`). Un clon limpio abre el **taller de zonas**. Puedes revisar coordenadas, polígonos, imágenes y créditos, incluido el MUSA, sin descargar la ciudad. Guarda los cambios en la carpeta de tu zona y recarga la página.

Para trabajar con **la ciudad completa**, descomprime el paquete cartográfico de trabajo y apunta el importador a la carpeta `atlas` que contiene. El importador comprueba el SHA-256 de cada recurso. El siguiente arranque usa automáticamente la ciudad:

```sh
npm run assets:import -- /ruta/al/paquete/atlas
npm run dev
```

Si ya tienes los archivos en un volumen compartido, puedes usar `ATLAS_ASSETS_DIR=/ruta/atlas npm run dev`. Para seguir viendo el taller con el paquete instalado, usa `npm run dev:zonas`.

## Agregar una zona

```sh
npm run zone:new -- mi-zona "Mi zona"
npm run validate
npm test
```

Cada carpeta de `zones/` aporta una colección al selector. Un punto necesita un identificador, un nombre y coordenadas WGS84. Puede sumar un perímetro, un mapa de suelo georreferenciado, una ilustración, un alias y enlaces a otros lugares de su colección. El buscador, el rótulo y `#lugar=mi-lugar` se generan a partir de esa ficha. [Guía de contribución](CONTRIBUTING.md) · [Ejemplo del MUSA](zones/universidad-de-guadalajara/MUSA.md)

## Dónde cambiar cada cosa

| Carpeta | Responsabilidad |
| --- | --- |
| `zones/` | Catálogo editorial, agrupación, recursos propios y procedencia por lugar. |
| `src/core/`, `src/terrain/`, `src/tiles/` | Proyección, cámara, interacción, elevaciones y carga geográfica bajo demanda. |
| `src/render/`, `src/places/` | Composición del mapa, arquitectura, infraestructura, panoramas y selección de recintos. |
| `src/mobility/`, `src/sky/` | Trenes, autobuses, autos, calandrias, peatones, vuelos y meteorología. |
| `src/experiences/` | Calendario, catálogo de guiños, dibujo de las escenas y sonido sintetizado. |
| `src/ui/` | Estructura de la página, estilos, etiquetas, paneles y búsqueda. |
| `scripts/`, `data/` | Validación, compilación y contrato verificable del paquete cartográfico. |
| `server/`, `tools/zone-preview/`, `tests/` | Servidor opcional, feeds, taller y comprobaciones. |

El punto de entrada es `src/boot.js`. El ensamblado genera un solo JavaScript para el navegador. Las imágenes, las celdas y las elevaciones continúan cargándose según la vista. [Arquitectura y formatos](docs/ARQUITECTURA.md)

## Publicación y licencias

`npm run build` genera `dist/` para un servidor estático. Para vuelos en vivo hay una variante con Node. Ambas sirven desde un dominio propio. [Guía de despliegue](docs/DESPLIEGUE.md)

El código original se distribuye bajo [MIT](LICENSE). La edición pública de Small GDL es recreativa y sin fines comerciales. La rama `gh-pages` contiene el visor compilado y los archivos que carga el navegador. Los datos, las tipografías y las ilustraciones conservan sus propias condiciones. [Fuentes y condiciones por recurso](docs/FUENTES.md)
