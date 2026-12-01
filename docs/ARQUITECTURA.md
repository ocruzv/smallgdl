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
| `art-inputs-*.bin` | JSON gzip de láminas, encuadres, ortofotos, celdas, panorama y recursos para la movilidad. |
| Celdas metropolitanas | Cabecera little-endian de tres longitudes uint32, seguida de los bloques deflate de geometría, materiales y cubiertas. Se leen cuando entran en la vista. |
| Relieve | Gzip de diferencias consecutivas Int16 por fila, iluminación Uint8 y rugosidad Uint8. Los parámetros de la cuadrícula viven en la escena. |
| Imágenes y fuentes | WebP u otro formato identificado en la extensión. Las miniaturas y las cachés en memoria reducen las decodificaciones. |

Los registros históricos incluyen geometrías y calibraciones dentro de los manifiestos base. Una colección los reutiliza con `base`. Las contribuciones nuevas pueden definirse enteramente en `zones/`, incluidos suelo, geometría e ilustración. Extender las redes de transporte o generar nuevas cuadrículas DEM exige producir esos insumos en su formato y acreditar sus fuentes.

El buscador descarga el callejero al abrirse. Los recorridos peatonales y las fachadas comerciales comparten grupos espaciales con el tráfico. La máscara de oclusión del primer cuadro se divide sin pérdida en bloques de 512 × 512 muestras. Se descargan cuando una persona o vehículo visible los necesita. En zoom cercano, el cliente elige una lámina AVIF de resolución completa cuando existe y usa la WebP si falla su decodificación.
