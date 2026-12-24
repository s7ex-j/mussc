# Mussc

Web y app para grupos musicales. De una canción saca los acordes, el pulso, el tono y la letra; cada músico la ve en su instrumento, y todos avanzan en la misma línea al mismo tiempo.

**Página:** https://s7ex-j.github.io/mussc/ · **Android:** [descargar el APK](https://github.com/s7ex-j/mussc/releases/latest) · **Navegador:** [abrir la app](https://s7ex-j.github.io/mussc/app.html)

## Qué hace

- **Todo desde el audio.** Separa la voz de los instrumentos y saca letra con tiempos, acordes sobre la sílaba donde cambian, tono, pulso, compases y partes. Las estrofas que se repiten se corrigen entre sí.
- **Una persona analiza, el grupo recibe.** El trabajo se hace en el equipo de quien sube la canción (computadora o APK); a los demás les llega la hoja.
- **Hojas de Word.** Lee la letra con acordes encima y la encaja con la grabación, con repeticiones y cambios de tono.
- **Tono y capo.** Sube o baja los acordes y el audio; sugiere el capo más fácil. Guitarra, charango, piano, bajo, voz, quena, zampoña, saxo, trompeta y flauta.
- **Grupo.** Nombre, foto, integrantes, repertorio y agenda. Se entra con un enlace, sin crear cuenta.
- **Atril horizontal.** La letra grande con su acorde encima y, al lado, cómo se toca, el que sigue, el pulso y el compás. Basta girar el teléfono.
- **Compases.** La canción escrita por barras, con el acorde en el pulso donde cambia.
- **En vivo.** Uno guía y los demás siguen en su atril, conectados directo entre ellos.
- **Práctica.** Acordes con su postura y los compases que avanzan, la melodía según el instrumento (agujeros de la quena, tubos de la zampoña, teclas, trastes) o la partitura con cursor. Con la grabación o con metrónomo, más lento, repitiendo compases, o esperando a quien toca por micrófono o teclado MIDI.
- **Instrumentos por separado.** Batería, bajo, guitarra, piano, voz y el resto, cada uno con su volumen. La primera vez baja un modelo de 59 MB.
- **Partitura de cada instrumento.** Escribe lo que toca cada uno: tablatura para guitarra, bajo y charango, dos manos para piano, tubos para zampoña, y la melodía con letra para los vientos. Se descarga en PDF (hojas A4) o MusicXML. También lee MusicXML y MIDI.
- **YouTube.** El video suena en su reproductor oficial y la app lo escucha por el micrófono.
- **Voz.** Mide el registro y arma el calentamiento según las canciones del ensayo.

## Cómo está hecho

HTML, CSS y JavaScript sin paso de compilación.

| Archivo | Contenido |
| --- | --- |
| `index.html`, `app.html` | Página de presentación y la app |
| `js/motor.js` | Detección de pulso (flujo espectral y programación dinámica), croma con separación armónica, acordes por Viterbi, melodía (YIN y Viterbi), encaje de hojas y cambio de tono por WSOLA |
| `js/musica.js` | Teoría: tonos, capo, digitaciones, lectura y escritura de hojas |
| `js/oido.js` | Compases, separación de voz y transcripción en el navegador, con ONNX Runtime |
| `js/pistas.js`, `js/arreglo.js` | Separación en seis pistas, mezclador, notas de cada una y su arreglo por instrumento |
| `js/nube.js`, `nube/` | Motor opcional en tu propia cuenta de Modal ([cómo instalarlo](nube/README.md)) |
| `js/arma.js` | Une las pasadas, corta versos, vota entre repeticiones y arma la hoja |
| `js/letra.js` | Versión ligera: Whisper con Transformers.js |
| `js/partitura.js`, `js/practica.js` | MusicXML, MIDI y práctica |
| `js/pdf.js` | Pasa la partitura a PDF, con trazos y no como imagen |
| `js/datos.js` | IndexedDB en cada equipo, registros firmados y sincronización directa |
| `android/` | App Android: abre la web, recibe «Compartir» y analiza con código nativo (`Oido.java`) |

El audio se analiza y se guarda en el equipo. Solo sale de él si activas el motor en la nube, y va a tu propia cuenta.

### Sin servidor

No hay base de datos. Cada integrante guarda una copia del grupo y los equipos se conectan directo entre ellos por WebRTC con [Trystero](https://github.com/dmotz/trystero). Repetidores públicos de Nostr solo sirven para que se encuentren, con el saludo cifrado. Cada cambio va firmado con la llave del grupo: el enlace de músico permite verificar y el de administrador, además, firmar. Quien tenga la versión más nueva se la pasa a los demás.

- Hace falta internet para encontrarse; en el mismo wifi los datos van de equipo a equipo.
- Los cambios llegan cuando coinciden dos equipos con la app abierta.
- Si se pierden todas las copias, o el enlace de administrador, no hay de dónde recuperarlos.

## Desarrollo

```sh
python3 -m http.server 8000
node --test 'pruebas/*.test.js'
```

El flujo **Teléfono** de Actions instala el APK en un emulador de Android y ensaya con dos navegadores más, sobre la web publicada y con audio sintético.

## Límites

- La detección es un punto de partida: rinde mejor con mezclas claras y peor con percusión densa o acordes muy extendidos.
- La letra cantada se transcribe con errores y conviene revisarla.
- Las notas de cada instrumento son un borrador: si dos tocan juntos en el mismo registro, se mezclan. Quena, zampoña, charango y violín quedan juntos en «Otros».
- La batería se oye por separado, pero no se escribe.
- La melodía sale de la voz separada: adornos, coros y notas muy cortas pueden salir mal.

Modelos: [HTDemucs de seis pistas](https://github.com/facebookresearch/demucs) de Meta (MIT) para separar instrumentos y [Basic Pitch](https://github.com/spotify/basic-pitch) de Spotify (Apache-2.0) para sus notas, [Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) de NVIDIA (CC BY 4.0), convertido por sherpa-onnx, [Spleeter](https://github.com/deezer/spleeter) de Deezer (MIT) y [Beat This!](https://github.com/CPJKU/beat_this) del CPJKU de Linz (MIT), versión pequeña, para los compases.

Bibliotecas: ONNX Runtime (MIT), Trystero (MIT), OpenSheetMusicDisplay (BSD-3), Transformers.js (Apache-2.0), Lucide (ISC). Tipografías Gabarito y Figtree (OFL).

## Autor y derechos

Hecho por [Jharol Vilca Ramos](https://github.com/s7ex-j). Copyright © 2026 Jharol Vilca Ramos. **Todos los derechos reservados.**

El código está a la vista, pero no es de código abierto: no se puede copiar, modificar, distribuir ni vender sin permiso escrito. La app publicada sí se puede usar gratis para ensayar. Las condiciones están en [LICENSE](LICENSE), y las bibliotecas y modelos de terceros, con sus licencias, en [TERCEROS.md](TERCEROS.md).
