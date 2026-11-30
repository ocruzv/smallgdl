# Despliegue en un dominio propio

El visor y los recursos pueden alojarse juntos. El paquete de entrada de esta edición requiere revisar los permisos de las fuentes antes de distribuirlo desde otro dominio. Usa el inventario para autorizar, sustituir o reconstruir esas capas. [Inventario](FUENTES.md)

## Hospedaje estático

GitHub Pages sirve [smallgdl.omarcruz.dev](https://smallgdl.omarcruz.dev/) desde la raíz de la rama `gh-pages`. Para actualizar esta edición, compila con el paquete cartográfico local y copia el contenido de `dist/` a esa rama. Conserva el archivo `CNAME` con el dominio y el archivo vacío `.nojekyll`. Los cambios en la rama se publican mediante GitHub Pages.

Con Node 22.13 o posterior, ejecuta `npm ci`, importa los recursos autorizados con `npm run assets:import -- /ruta/atlas` y ejecuta `npm run build`. Publica **el contenido de `dist/`**. El mapa funciona en la raíz del dominio o en un directorio que termine en `/`, por ejemplo `/mapa/`. El navegador conserva en el fragmento los enlaces a lugares. El modo estático utiliza vuelos de archivo y no solicita el feed en vivo.

Sube primero los archivos con hash de `dist/atlas/` y al final `index.html`. Mantén los archivos de la versión anterior mientras haya usuarios con la página abierta. Sirve el HTML con `Cache-Control: no-cache` y los archivos versionados con `public, max-age=31536000, immutable`. Los archivos `.bin` son `application/octet-stream`. El cliente descomprime los manifiestos y el relieve; conserva sus bytes al enviarlos. Verifica que una petición a un recurso inexistente responda 404.

## Servidor Node con vuelos en vivo

Ejecuta `npm run build:server` y `HOST=0.0.0.0 PORT=8080 npm start`. Coloca tu proxy HTTPS delante de ese puerto y enruta tanto `/` como `/api/vuelos` al proceso. En este modo el servidor se instala en la raíz del dominio. Usa el registro DNS y el certificado que proporcione tu alojamiento.

El servidor conserva una lectura ADS-B reciente y limita las consultas por proceso. Puede responder «Sin lectura reciente» cuando el proveedor no devuelve datos vigentes. El tráfico TomTom se conecta al introducir una clave en la pestaña. El tiempo usa Open-Meteo. Para uso público, revisa el plan y las condiciones de los servicios que actives.

## Comprobar o revertir una versión

Abre `/#lugar=musa`, aleja el zoom hasta el relieve y busca «Pirámide del Sol». Revisa una vista móvil y las solicitudes de `atlas/`. En el despliegue con servidor, prueba también `/api/vuelos`. Guarda juntos el código, el manifiesto de hashes y el directorio de cada versión desplegada. Para revertir un cambio, restaura la edición completa o su HTML junto a los recursos correspondientes.

## Una copia para abrir sin servidor

`npm run build:file -- /ruta/guadalajara-isometrica.html` empaqueta en un único HTML los recursos utilizados por esta edición. Ábrelo directamente para explorar sin conexión. Los binarios se convierten en recursos del navegador cuando la cámara los necesita. Para vuelos actuales, sirve el mapa por HTTP con su ruta `/api/vuelos`. La exportación completa conserva las condiciones de sus datos y arte.
