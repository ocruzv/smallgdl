# Taller del primer cuadro

La lámina cubre la Cruz de Plazas, el Teatro Degollado, los pasajes de Plaza Tapatía, San Juan de Dios y el Cabañas. La cámara usa la proyección del visor. Las coordenadas de edición están en metros locales, con X hacia el este e Y hacia el norte.

## Editar una cuadra

1. Localiza la huella en `geometria.json.gz`. Contiene anillos exteriores y patios, alturas, calles, áreas peatonales, fuentes y árboles en la misma cuadrícula. Los registros de `buildings` guardan anillos exteriores, patios, altura, semilla y monumento. San Juan de Dios lleva una sexta columna para distinguir la infraestructura de transporte.
2. En `primer-cuadro.js`, ajusta el tramo y la orientación de la fachada. Cada hoja de materiales tiene seis alzados en dos columnas y tres filas. El pintor adapta los vanos a la longitud del frente y calcula la orientación hacia las calles y plazas.
3. Con el paquete cartográfico importado, Chrome de escritorio y las dependencias de npm instaladas, ejecuta `npm run centro:hornear`. Si editaste la silueta de un edificio, regenera también la máscara de profundidad con `python3 tools/centro/profundidad.py` en un entorno con Pillow y NumPy.
4. Compila con `npm run build`. Compara el mapa a zoom medio y cercano con **Capas → Nombres del mapa** apagado. La vista de conjunto y cada mosaico de detalle comparten el encuadre y la luz. El margen de cuatro píxeles alrededor de cada mosaico evita cortes al mover la cámara.

El visor carga los WebP terminados. La geometría de preparación y las hojas de materiales sólo se usan en el taller. En el tramo que pasa bajo la fuente de Quetzalcóatl se omite el polígono de transporte subterráneo al dibujar tanto el color como la profundidad. Los dos andenes exteriores y los accesos se representan en superficie.

## Procedencia

Las huellas, patios, trazos viales y superficies usan el material cartográfico acreditado por el proyecto. La imagen de azoteas procede de la ortofoto de Guadalajara de Catastro/IIEG de 2017. Los alzados de cantera, locales, balcones y medianeras son interpretaciones ilustradas con IA. Los toldos, tinacos y cuartos de servicio son detalles interpretativos. El inventario reúne atribuciones y condiciones por recurso. [Fuentes del atlas](../../docs/FUENTES.md)

La guía arquitectónica de Jalisco documenta los portales históricos. La galería municipal de Plaza Tapatía orienta los colores, los andadores y las fachadas que miran a la explanada. El Magno Centro Joyero utiliza su propia huella y una elevación ilustrada con vanos verticales. [Guía arquitectónica de Jalisco](https://sc.jalisco.gob.mx/sites/sc.jalisco.gob.mx/files/guia_arquitectonica1.pdf#page=31) · [Galería de Plaza Tapatía](https://tequiero.guadalajara.gob.mx/lugares/plaza-tapatia) · [Magno Centro Joyero](https://magnocentrojoyero.com/contacto.php) · [Huella en OpenStreetMap](https://www.openstreetmap.org/way/165212182)
