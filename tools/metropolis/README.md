# Taller del valle de Guadalajara

El repositorio contiene las capas preparadas. El visor y la compilación normal leen esos archivos. Para renovar una capa, prepara una carpeta de insumos y el paquete base del atlas. Los nombres y créditos corresponden a la [edición documentada](../../docs/FUENTES.md).

| Insumo | Preparación |
| --- | --- |
| Edificación, transporte, usos y espacios verdes | Descarga `building`, `segment`, `land_use`, `land` y `place` del corte Overture `2026-11-18.0` en GeoParquet, con caja `-103.581,20.458,-103.113,20.896`. Guarda cada archivo como `TIPO.parquet`. |
| Cartografía catastral y arbolado | Descomprime los SHP municipales de 2017 del IIEG para Guadalajara, Zapopan, San Pedro Tlaquepaque y Tonalá, conservando los nombres originales. Para Guadalajara usa la ortofoto RGB georreferenciada a 0.80 m como `ortofoto-gdl-080.tif`. |
| Alturas | Usa el manifiesto de Open Buildings Temporal para el año 2023 con las teselas que cubren Jalisco. `alturas.py INSUMOS MANIFIESTO` genera `alturas.npy` con muestras cada 6 m. |
| Vegetación y color regional | `satelite.py INSUMOS` prepara el mosaico Sentinel-2 y registra las escenas. `ndvi.py INSUMOS` calcula el índice de vegetación sobre la misma cuadrícula. |
| Vuelo municipal y OSM | `vuelo.py INSUMOS` consulta el WMS de Zapopan. Coloca el extracto de Jalisco de OpenStreetMap en `INSUMOS/jalisco.pbf`. El contraste municipal también lee las correcciones de Microsoft guardadas en `zones/centro-historico/edificios-metro.json`. |

El taller usa Python con NumPy, SciPy, PyArrow, Shapely 2, Pillow, Rasterio, PyProj, PyShp y Osmium. Desde esta carpeta, ejecuta:

```sh
python exterior.py "$INSUMOS"
python catastro.py "$INSUMOS" "$ATLAS_ASSETS_DIR"
python arbolado.py "$INSUMOS" "$ATLAS_ASSETS_DIR"
python ortofotos.py "$INSUMOS" "$ATLAS_ASSETS_DIR"
python cubiertas.py "$INSUMOS"
python suelo.py "$INSUMOS"
python miniaturas.py "$ATLAS_ASSETS_DIR"
```

Los archivos `.pack` agrupan celdas de 512 m. Cada registro guarda dos índices de 16 bits con signo y la longitud del cuerpo en 32 bits, en orden little endian. La compilación los transforma en recursos inmutables por contenido. Al navegar fuera de la maqueta interior, las URL de detalle se descubren en el grupo geográfico de 2,048 m.

Para renovar las vistas medias, compila el sitio con las capas recién preparadas, sirve `dist/` y ejecuta desde la raíz del repositorio:

```sh
node tools/centro/barrios/panorama.mjs http://127.0.0.1:5173/
node tools/centro/barrios/panorama.mjs http://127.0.0.1:5173/ --exterior
python tools/metropolis/panoramas.py "$ATLAS_ASSETS_DIR"
npm run build
```

El horneado usa Chromium y el mismo pintor de fachadas, árboles y azoteas que el visor. El manifiesto de cada carpeta identifica los mosaicos vigentes.
