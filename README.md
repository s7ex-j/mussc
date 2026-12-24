# Sala de ensayo

Web y app para grupos musicales. De una canción saca los acordes, el pulso, el tono y la letra; cada músico la ve en su instrumento, y todos avanzan en la misma línea al mismo tiempo.

**Abrir:** https://s7ex-j.github.io/sala-de-ensayo/ · **Android:** [descargar el APK](https://github.com/s7ex-j/sala-de-ensayo/releases/latest)

## Qué hace

- **Acordes desde el audio.** Detecta pulso, tono y acordes, y marca los dudosos para corregirlos con un toque.
- **Letra desde el audio.** Transcribe con Whisper en el propio equipo y reparte los acordes sobre las palabras.
- **Hojas de Word.** Lee la letra con acordes encima y la encaja con la grabación, con repeticiones y cambios de tono.
- **Tono y capo.** Sube o baja los acordes y el audio; sugiere el capo más fácil. Guitarra, charango, piano, bajo, voz, saxo, trompeta y flauta.
- **Grupo.** Nombre, foto, integrantes, repertorio y agenda. Se entra con un enlace, sin crear cuenta.
- **Atril horizontal.** La letra grande con su acorde encima y, al lado, cómo se toca, el que sigue, el pulso y el compás. Basta girar el teléfono.
- **Compases.** La canción escrita por barras, con el acorde en el pulso donde cambia.
- **En vivo.** Uno guía y los demás siguen en su atril, conectados directo entre ellos.
- **Práctica.** Notas y acordes que caen y esperan; escucha por micrófono o teclado MIDI.
- **Partituras.** Lee MusicXML y MIDI, y escribe los acordes de una canción en MusicXML.
- **YouTube.** El video suena en su reproductor oficial y la app lo escucha por el micrófono.
- **Voz.** Mide el registro y arma el calentamiento según las canciones del ensayo.

## Cómo está hecho

HTML, CSS y JavaScript sin paso de compilación.

| Archivo | Contenido |
| --- | --- |
| `js/motor.js` | Detección de pulso (flujo espectral y programación dinámica), croma con separación armónica, acordes por Viterbi, encaje de hojas y cambio de tono por WSOLA |
| `js/musica.js` | Teoría: tonos, capo, digitaciones, lectura y escritura de hojas |
| `js/letra.js` | Whisper con Transformers.js |
| `js/partitura.js`, `js/practica.js` | MusicXML, MIDI y práctica |
| `js/datos.js` | IndexedDB en cada equipo, registros firmados y sincronización directa |
| `android/` | App Android que abre la web y recibe «Compartir» |

El audio nunca se sube: se analiza y se guarda en el equipo.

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
- La partitura generada contiene acordes y bajo, no la melodía de la voz.

Bibliotecas: Trystero (MIT), OpenSheetMusicDisplay (BSD-3), Transformers.js (Apache-2.0), Lucide (ISC). Tipografías Gabarito y Figtree (OFL).
