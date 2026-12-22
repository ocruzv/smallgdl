# Cómo se construye un fotograma

`scripts/build.mjs` descubre las colecciones y verifica con SHA-256 los recursos del paquete. Lee las dos escenas base comprimidas, aplica las fichas geográficas y registra las ilustraciones y los suelos con nombre por contenido. Las opciones del selector y los créditos salen del mismo catálogo. El resultado contiene HTML, un cliente compilado con esbuild y recursos estáticos con hash. El servidor Node es opcional.

`src/boot.js` carga en paralelo los manifiestos de escena y arte. `src/main.js` pasa ambos objetos al motor e inicializa los índices y controles antes de la llegada a la Catedral. Las funciones de inicialización expresan el orden de arranque. Evita leer el DOM, iniciar relojes o descargar imágenes al importar un módulo.

`src/render/frame.js` ordena suelo, edificios, infraestructura, etiquetas y actores. La superficie de relieve dibuja primero el plano, lo deforma con alturas numéricas y aplica la proyección inversa al tocar el terreno. El plano temporal cambia el alto y el contexto de dibujo durante ese paso. Los módulos lectores acceden a la cámara y al lienzo actuales mediante `viewport`. Las animaciones de movilidad tienen su propio reloj y dibujan en `#vehicles`, independientemente de la malla de terreno.

## Tres espacios de coordenadas

1. Las contribuciones usan WGS84 en grados. `localPoint` las convierte a metros este/norte respecto de `[-103.3429, 20.6768]`.
2. `plane` gira −43° y aplica un factor vertical de 0.65 al suelo y 0.79 a la altura. `art.plate` está en este plano isométrico.
3. La cámara, el zoom y la elevación producen píxeles CSS. Los lienzos de ciudad y vehículos eligen sus densidades por separado.

## Insumos del mapa completo

`data/assets.lock.json` identifica el manifiesto de escena, el de ilustración y el digest de cada binario. El paquete externo contiene únicamente las entradas de la edición base. Los archivos generados al compilar una zona propia se agregan al directorio de salida.

| Recurso | Contenido |
| --- | --- |
| `scene-data-*.bin` | JSON gzip de edificios, lugares, calles, estaciones, recorridos, polígonos y referencias al relieve. |
| `jardines-*.bin` | Caminos, canchas y vegetación de plazas y parques por grupos de 4,096 m. La selección y los volúmenes de edificios se mantienen en el manifiesto inicial. |
| `art-inputs-*.bin` | JSON gzip de láminas, encuadres, ortofotos, celdas, panorama y recursos para la movilidad. |
| Celdas metropolitanas | Cabecera little-endian de tres longitudes uint32, seguida de los bloques deflate de geometría, materiales y cubiertas. Se leen cuando entran en la vista. |
| Relieve | Gzip de diferencias consecutivas Int16 por fila, iluminación Uint8 y rugosidad Uint8. Los parámetros de la cuadrícula viven en la escena. |
| Imágenes y fuentes | WebP u otro formato identificado en la extensión. Las miniaturas y las cachés en memoria reducen las decodificaciones. |

Los registros históricos incluyen geometrías y calibraciones dentro de los manifiestos base. Una colección los reutiliza con `base`. Las contribuciones nuevas pueden definirse enteramente en `zones/`, incluidos suelo, geometría e ilustración. Extender las redes de transporte o generar nuevas cuadrículas DEM exige producir esos insumos en su formato y acreditar sus fuentes.

El buscador descarga el callejero al abrirse. Los recorridos peatonales y las fachadas comerciales comparten grupos espaciales con el tráfico. La máscara de oclusión del primer cuadro se divide sin pérdida en bloques de 256 × 256 muestras. Se descargan cuando una persona o vehículo visible los necesita. En zoom cercano, el cliente elige una lámina AVIF de resolución completa cuando existe y usa la WebP si falla su decodificación.

## Cobertura y niveles de detalle

`data/coverage.json` define el radio de la maqueta interior y el del tejido metropolitano. Los vértices de las extensiones se guardan en medios metros relativos a cada cuadrícula de 512 m. Los polígonos conservan sus anillos interiores. Las referencias de geometría y ortofoto exterior, el arbolado, los frentes, el tráfico y los paseos comparten grupos de 2,048 m que se descubren al acercarse.

Los panoramas se hornean con la proyección y los materiales del visor. La vista media interior usa cuadrados proyectados de 800 m, la exterior de 1,600 m y la vista lejana de 3,200 m. El vuelo a la Catedral usa una miniatura independiente. Consulta el [taller metropolitano](../tools/metropolis/README.md) para regenerar las capas.

La primera imagen del valle viaja en el HTML (unos 14 kB antes de codificación). La llegada la sustituye por una vista de mayor resolución y selecciona un único encuadre de la Catedral cuando cubre la pantalla. Al acercarse a un cerro, el relieve usa cuadrículas de 256 intervalos con una fila y una columna compartidas. Desde lejos usa un muestreo cada 128 m. El arbolado y las fachadas metropolitanas se dibujan al explorar el entorno.


## Guiños y renderizado

El reloj de la simulación gobierna vehículos, paseos, guiños y el avance del modo TV. La hora civil en `America/Mexico_City` controla la altura solar y el calendario. La fecha se consulta una vez por minuto. La hora manual mantiene la fecha de Guadalajara. Las escenas nocturnas y la tormenta afectan al dibujo mientras están activas. Los vuelos observados y el clima consultado conservan sus propias fuentes.

`src/experiences/catalog.js` relaciona identificadores, lugares, textos y palabras secretas. `src/ui/stories.js` controla la sesión, los enlaces y las miniaturas locales. El campo `guino` del fragmento URL activa una escena, por ejemplo `#guino=campanas&toques=3&fase=3.8&pausa=1`. El mapa comparte también el instante, la fase y las elecciones. La clave de andén identifica línea, sentido, unidad simulada y parada. Las tarjetas del álbum se generan a partir de los dos lienzos y carecen de controles incrustados.

Cuando el centro opaco de una ilustración cubre la pantalla, el visor omite el dibujo de las calles y el tráfico ocultos. El borde difuminado conserva la composición geográfica. Las ortofotos de las celdas contiguas solo se solicitan cuando su suelo o una cubierta las requieren. Las fachadas se descartan al quedar fuera de la vista antes de resolver sus texturas.

Para comparar descargas, ejecuta `npm run build` y `npm start`. En Chrome con ventana de 1280 × 800, carga el inicio y visita en orden `#lugar=santa-tere`, `#lugar=nueve-esquinas`, `#lugar=minerva`, `#lugar=estadio-akron` y `#lugar=cerro-del-cuatro`. Espera a que la red quede inactiva en cada parada y suma `encodedBodySize` de las solicitudes de `/atlas/`. El resultado varía con el tamaño, la densidad de pantalla y la caché.
