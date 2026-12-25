# Motor en la nube (opcional y experimental)

**No lo necesitas para usar Mussc.** La app ya separa instrumentos y saca notas en tu propio equipo, gratis. Esto sirve si tu equipo tarda demasiado o se queda sin memoria, o si quieres probar un modelo más grande.

> **Estado: experimental.** El programa está escrito y la conexión con la app se probó con un servidor de imitación, pero todavía nadie lo ha corrido en una tarjeta gráfica real. Puede fallar al instalar. Si pasa, abre un [issue](https://github.com/s7ex-j/mussc/issues) con el mensaje de error y sin tu llave.

## Qué hace y qué no

| | En tu equipo | En la nube |
| --- | --- | --- |
| Tono, compases y acordes | Sí | No, los sigue sacando tu equipo |
| Letra | Sí | No, la sigue sacando tu equipo |
| Separar batería, bajo, guitarra, piano, voz y resto | Sí, lento | Sí |
| Escribir las notas de cada instrumento | Sí | Sí, con [Dettato](https://github.com/kobimusic/dettato), un modelo más grande |

Solo lo instala quien analiza las canciones. El resto del grupo no hace nada: recibe la hoja como siempre.

## Cuánto cuesta

Modal cobra por segundo de uso. Su plan gratuito incluye 30 dólares de crédito al mes y la tarjeta T4 que usa este programa sale a unos 0.54 dólares por hora, más algo de procesador y memoria ([precios](https://modal.com/pricing), diciembre de 2026). Una canción debería tomar pocos minutos. Cuando no la usas, se apaga sola y no cobra.

Para que nunca te cobren de verdad, pon el límite de gasto en cero (paso 2).

## Antes de empezar

- Necesitas una computadora con Python 3.10 o más nuevo y una terminal. Es una sola vez; después lo usas también desde el celular.
- La canción **sale de tu equipo** hacia tu cuenta de Modal. Los resultados quedan ahí unos días y luego se borran solos.

## Instalar

### 1. Crea tu cuenta

Entra a [modal.com](https://modal.com) y regístrate. Es posible que te pida una tarjeta.

### 2. Pon el límite en cero

En **Settings → Usage & Billing**, escribe **0** en *Spend limit*. Por defecto no es cero. Así, al acabarse el crédito gratis, se detiene en vez de cobrarte.

### 3. Baja el programa

Descarga [`mussc.py`](https://github.com/s7ex-j/mussc/blob/main/nube/mussc.py) con el botón de la flecha (*Download raw file*) y abre una terminal en la carpeta donde quedó.

### 4. Instala la herramienta de Modal

En Linux (Kali, Ubuntu, Debian) o Mac:

```sh
python3 -m venv modal-env
source modal-env/bin/activate
pip install modal
```

En Windows, con PowerShell:

```powershell
py -m venv modal-env
modal-env\Scripts\Activate.ps1
pip install modal
```

El entorno `modal-env` no es un adorno: sin él, Kali y Debian responden `externally-managed-environment`. Si cierras la terminal, repite la segunda línea antes de seguir.

### 5. Conéctala con tu cuenta

```sh
modal setup
```

Se abre el navegador; acepta y vuelve a la terminal.

### 6. Crea tu llave

```sh
python -c "import secrets; print(secrets.token_urlsafe(24))"
```

Sale un texto largo: es tu llave. Cópiala y ponla en lugar de `TU_LLAVE`:

```sh
modal secret create mussc-llave LLAVE=TU_LLAVE
```

### 7. Súbelo

```sh
modal deploy mussc.py
```

La primera vez tarda varios minutos porque baja los modelos. Al final muestra una dirección que termina en `.modal.run`.

### 8. Conéctalo con Mussc

En la app, abre una canción → **⋯ → Motor en la nube**. Pega la dirección y la llave, y pulsa **Probar y guardar**. Desde ahí se usa solo al separar por instrumento.

Haz lo mismo en cada equipo donde analices canciones. La llave queda guardada solo en ese equipo y no viaja al grupo. **No la publiques:** quien la tenga gasta tu crédito.

## Si algo falla

| Lo que ves | Qué hacer |
| --- | --- |
| `externally-managed-environment` | Te faltó el entorno del paso 4 |
| `modal: command not found` | Activa otra vez el entorno: `source modal-env/bin/activate` |
| `running scripts is disabled` en Windows | Ejecuta `Set-ExecutionPolicy -Scope Process RemoteSigned` y repite el paso 4 |
| `Secret 'mussc-llave' not found` | Repite el paso 6 y luego el 7 |
| La app dice que la llave no es correcta | Crea otra: `modal secret create --force mussc-llave LLAVE=OTRA_LLAVE` y repite el paso 7 |
| La app dice que no llega al motor | Revisa que la dirección empiece con `https://` y termine en `.modal.run` |
| La app dice que está ocupado o llegó a su límite | Se acabó el crédito del mes o hay otra canción en proceso |
| La canción no entra | El máximo es 60 MB y 12 minutos |

Para ver qué pasó por dentro: `modal app logs mussc`.

## Quitarlo

En la app, **⋯ → Motor en la nube → Dejar de usarlo**. En la terminal:

```sh
modal app stop mussc
modal secret delete mussc-llave
```
