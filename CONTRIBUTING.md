# Contribuir una zona

## Un lugar que se pueda visitar

Ejecuta `npm run zone:new -- mi-zona "Mi zona"`. En `zones/mi-zona/zone.json`, agrega un objeto a `places`. Este ejemplo de formato usa un punto ilustrativo y un nombre de prueba. Sustitúyelos por un lugar comprobado antes de abrir tu contribución.

```json
{
  "id": "mi-zona",
  "name": "Mi zona",
  "places": [
    {
      "id": "patio-de-prueba",
      "name": "Patio de prueba",
      "coordinates": [-103.35, 20.675],
      "kind": "Patio",
      "alias": "Patio de ensayo | Patio del barrio",
      "note": "Acceso por el costado sur."
    }
  ]
}
```

Las coordenadas van en orden **longitud, latitud**. Usa identificadores estables en minúsculas con guiones. Cambiar un identificador que ya se publicó afecta los enlaces compartidos. El campo opcional `short` acorta el rótulo y `label` permite ajustar el texto del selector. Los campos `base` y `builtin` de algunas colecciones conservan la asociación con registros del atlas histórico.

## Del punto al edificio

- **Huella.** Añade `ring` como un anillo exterior WGS84 con al menos tres vértices distintos y repite el primero al final. El mapa deriva los límites, encuadra el edificio y permite tocar el perímetro. Un lugar puntual puede quedar sin huella.
- **Sectores separados.** Usa `sectors` en vez de `ring` para un parque dividido por una avenida. Cada elemento es un anillo WGS84 cerrado. Con `excludeThroughTraffic: true` se excluyen los interiores de la circulación. `bakedTrees: true` indica que la lámina ya contiene el arbolado. Al mejorar un recinto genérico, `replacesCivic` conserva su enlace anterior y unifica las búsquedas. El Parque de la Revolución, en la colección Americana, muestra los dos jardines de una misma ficha.
- **Ilustración.** Guarda un WebP o PNG transparente junto a la ficha. Agrega `art` con `file`, `credit` y `plate`. El rectángulo expresa `[izquierda, arriba, ancho, alto]` en metros del plano isométrico. Proyecta los puntos de contacto de los muros con `plane(localPoint(coordinates))` de `src/core/projection.js`. Alinea el pie del dibujo antes de ajustar la cubierta. El campo opcional `top` expresa la altura ilustrada en metros y sitúa el rótulo. El MUSA incluye una placa registrada y referencias en su propia carpeta. Para una lámina de gran tamaño, `art.thumbnail` permite indicar una miniatura con la misma transparencia y encuadre. El visor la usa cuando la vista requiere hasta 360 píxeles.
- **Suelo nuevo.** En la raíz del documento de zona puedes añadir una imagen con norte hacia arriba y extensión geográfica conocida. Por ejemplo, `"ground": {"file":"suelo.webp","bbox":[-103.36,20.67,-103.35,20.68],"credit":"Autor y condiciones del recurso"}`. La cámara incorpora la extensión y el motor carga la imagen cuando entra en vista. Las construcciones y las rutas del nuevo sector necesitan sus propias fuentes.
- **Recorrido.** Un lugar puede contener `"links": [{"to":"otro-lugar","text":"Visitar el siguiente lugar"}]`. El destino debe pertenecer a la misma colección. Las glorietas de Ciudad del Sol usan esta función.
- **Procedencia.** Incluye en la carpeta un archivo Markdown con fuente, fecha de consulta o edición, autoría, licencia y ajustes de escala o perspectiva. Si sólo usaste una fotografía para estudiar el edificio, enlaza su ficha. El campo `credit` de los recursos nuevos aparece en los créditos del visor.

## Comprobar una aportación

1. Ejecuta `npm run validate` y `npm test`. Las comprobaciones revisan las referencias, la geometría, los recursos y la compilación del cliente. La automatización de GitHub corre ambas en cada contribución.
2. Abre `npm run dev:zonas` y revisa la ficha. Con el paquete instalado, `npm run dev` prueba la ciudad completa. Reconstruye el mapa al editar el catálogo completo. En el taller basta recargar.
3. Prueba la búsqueda por nombre y alias, el selector y una entrada directa como `/#lugar=patio-de-prueba`. Comprueba el contacto con la calle y los edificios vecinos al acercarte y alejarte. Una captura de contexto y otra de detalle ayudan a revisar la contribución.

Con la ciudad completa corriendo y Chrome instalado, `npm run test:browser -- http://127.0.0.1:5173/` comprueba el zoom, la búsqueda y los enlaces directos en dos tamaños de pantalla. Agrega el id de tu lugar al final para incluirlo en el recorrido. Puedes indicar otro ejecutable Chromium mediante `BROWSER_PATH`.

## Ilustrar el primer cuadro

Para cambiar un frente comercial, los materiales de una manzana o las plazas entre la Catedral y el Cabañas, usa el taller del Centro. [Preparación y fuentes](tools/centro/README.md)
