# Taller del primer cuadro

La lámina cubre la Cruz de Plazas, el Teatro Degollado, los pasajes de Plaza Tapatía, San Juan de Dios y el Cabañas. La cámara usa la proyección del visor. Las coordenadas de edición están en metros locales, con X hacia el este e Y hacia el norte.

La lámina histórica toma el suelo y las azoteas de las mismas celdas de ortofoto que dibuja el visor alrededor del Centro. La panorámica metropolitana incorpora la lámina ya corregida antes de reducir su resolución. Así se conserva el color en los límites del primer cuadro y entre niveles de zoom.

## Completar las huellas

La lámina y la máscara de profundidad leen la base y `complemento.json.gz` en el mismo orden. Para actualizar el complemento tras editar la base, descarga el [Catastro de Guadalajara de 2017 del IIEG](https://iieg.gob.mx/ns/wp-content/uploads/2019/11/Guadalajara_2017_Catastro.zip). Con Python 3.12, Shapely 2, pyproj y pyshp 3, ejecuta `python3 tools/centro/completar.py Guadalajara_2017_Catastro.zip`. El ZIP solo se usa en este paso. Para proteger los parques, plazas y accesos del visor, el script lee la escena importada en `.atlas`. Si la tienes en otro directorio, pásalo como segundo argumento.

El taller conserva las huellas originales y reserva sus patios. Descuenta las áreas públicas y otros obstáculos de cada candidata. Descarta los recortes estrechos o con menos del 55 % de superficie libre y resuelve solapes entre candidatas. Para estimar la altura, asigna 3.25 m por nivel, hasta 12 niveles, y suma 85 cm de pretil. La tabla DBF publicada termina antes que la geometría. Se usa una planta cuando falta el nivel.

El pintor compartido en `src/render/roofs.js` alinea materiales y accesorios con la arista mayor. Usa distancias a los bordes exteriores e interiores para colocar el equipo. Las posiciones se calculan en metros locales para conservarlas entre escalas y mosaicos.

## Editar una cuadra

1. Localiza la huella en `geometria.json.gz`. Contiene anillos exteriores y patios, alturas, calles, áreas peatonales, fuentes y árboles en la misma cuadrícula. Los registros de `buildings` guardan anillos exteriores, patios, altura, semilla y monumento. San Juan de Dios lleva una sexta columna para distinguir la infraestructura de transporte.
2. En `primer-cuadro.js`, ajusta el tramo y la orientación de la fachada. Cada hoja de materiales tiene seis alzados en dos columnas y tres filas. El pintor adapta los vanos a la longitud del frente y calcula la orientación hacia las calles y plazas.
3. Con el paquete cartográfico importado, Chrome de escritorio y las dependencias de npm instaladas, ejecuta `npm run centro:hornear`. Si editaste la silueta de un edificio, regenera también la máscara de profundidad con `python3 tools/centro/profundidad.py` en un entorno con Pillow y NumPy.
4. Regenera las variantes y los fragmentos según **Carga del primer cuadro**. Compila con `npm run build`. Compara el mapa a zoom medio y cercano con **Capas → Nombres del mapa** apagado. La vista de conjunto y cada mosaico de detalle comparten el encuadre y la luz. El margen de cuatro píxeles alrededor de cada mosaico evita cortes al mover la cámara.

El visor carga los WebP terminados. La geometría de preparación y las hojas de materiales sólo se usan en el taller. En el tramo que pasa bajo la fuente de Quetzalcóatl se omite el polígono de transporte subterráneo al dibujar tanto el color como la profundidad. Los dos andenes exteriores y los accesos se representan en superficie.

## Procedencia

Las huellas, patios, trazos viales y superficies usan el material cartográfico acreditado por el proyecto. La imagen de azoteas procede de la ortofoto de Guadalajara de Catastro/IIEG de 2017. Los alzados de cantera, locales, balcones y medianeras son interpretaciones ilustradas con IA. Los toldos, tinacos y cuartos de servicio son detalles interpretativos. El inventario reúne atribuciones y condiciones por recurso. [Fuentes del atlas](../../docs/FUENTES.md)

La guía arquitectónica de Jalisco documenta los portales históricos. La galería municipal de Plaza Tapatía orienta los colores, los andadores y las fachadas que miran a la explanada. El Magno Centro Joyero utiliza su propia huella y una elevación ilustrada con vanos verticales. [Guía arquitectónica de Jalisco](https://sc.jalisco.gob.mx/sites/sc.jalisco.gob.mx/files/guia_arquitectonica1.pdf#page=31) · [Galería de Plaza Tapatía](https://tequiero.guadalajara.gob.mx/lugares/plaza-tapatia) · [Magno Centro Joyero](https://magnocentrojoyero.com/contacto.php) · [Huella en OpenStreetMap](https://www.openstreetmap.org/way/165212182)

## Barrios a 10 km de la Catedral

El límite se mide sobre el suelo desde el centro de la Catedral. Dentro del mosaico histórico se pintan paredes y azoteas al preparar la lámina. En las manzanas metropolitanas se elige entre veinte alzados de casas, talleres, naves, departamentos y comercios. Los frentes comerciales se eligen por proximidad a un lugar cartografiado. Su aspecto es una interpretación. Un patio o una medianera conserva su tratamiento propio.

1. Para regenerar la selección de comercios y los paseos, instala PyArrow, NumPy y Shapely 2. Ejecuta `python3 tools/centro/barrios/calles.py DIRECTORIO_PARQUET DIRECTORIO_ATLAS`. Los archivos de Overture que necesita son `places.parquet` y `roads.parquet`.
2. Ejecuta `npm run centro:hornear`, `npm run build` y `npm start`. Con el servidor abierto, ejecuta `node tools/centro/barrios/panorama.mjs http://127.0.0.1:5173/`. Si el paquete está fuera de `.atlas`, conserva la variable `ATLAS_ASSETS_DIR` al preparar los mosaicos.
3. Vuelve a compilar para incorporar los mosaicos nuevos. El panorama usa el mismo pintor que la vista cercana. Hasta diez kilómetros de la Catedral, los peatones recorren tramos ilustrativos de banqueta trazados a partir de calles públicas, recortados contra calzadas, edificios y andadores existentes.

El taller prepara una miniatura del Centro y dos resoluciones por mosaico. Ambas conservan el margen de la lámina original. El visor elige según el zoom y la densidad de píxeles de la pantalla. La preparación de los datos de árboles, coches y edificios periféricos se hace durante la compilación en grupos de 2.048 km por lado.

Para preparar variantes AVIF de las láminas terminadas, ejecuta `python3 tools/centro/compactar.py` con Pillow y soporte AVIF. El índice las vincula al hash de la lámina WebP de origen. El visor conserva esta última como alternativa.

El script `tools/centro/barrios/edificios.py` coteja la geometría del atlas con huellas de Microsoft, etiquetas de OSM, edificios de Overture y el raster local de alturas de 2023. Su cabecera describe los cinco insumos. El raster usa píxeles de 6 m con esquina noroeste en (−10752, 10752) metros locales. La entrada de Microsoft es NDJSON gzip con las teselas 023301102, 023301103, 023301120 y 023301121. Cada edición conserva el índice del edificio existente y su altura anterior. Los anillos de huellas nuevas se expresan en medios metros.

## Carga del primer cuadro

El vuelo usa un panorama ligero y una lámina de la Catedral ajustada al encuadre. Al explorar, el visor elige entre el mosaico intermedio, la lámina completa y los fragmentos visibles de 80 metros. Para regenerar los fragmentos y los dos encuadres de llegada desde los originales, ejecuta `python3 tools/centro/fragmentos.py` con Pillow y su codificador AVIF.


Si solo cambia la lámina histórica, regenera sus variantes con `compactar.py` y `fragmentos.py`, compila el sitio y, con el servidor abierto, ejecuta `node tools/centro/barrios/panorama.mjs http://127.0.0.1:5173/ --centro`. Este paso actualiza las teselas que tocan el primer cuadro. Desde la raíz, `python tools/metropolis/panoramas.py "$ATLAS_ASSETS_DIR"` propaga el resultado a las vistas lejanas y al vuelo de llegada. Vuelve a compilar al terminar.
