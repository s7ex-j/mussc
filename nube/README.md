# Motor en la nube (opcional)

La app separa instrumentos y saca notas en tu propio equipo. Si prefieres que lo haga una tarjeta gráfica, este programa lo instala en **tu cuenta** de [Modal](https://modal.com). Usa [Dettato](https://github.com/kobimusic/dettato), más exacto que el modelo que cabe en un navegador.

Solo hace falta que lo tenga quien analiza las canciones. El resto del grupo recibe la hoja como siempre.

## Antes de empezar

- La canción **sale de tu equipo** hacia tu cuenta de Modal. Los resultados quedan ahí unos días y luego se borran solos.
- Modal pide una tarjeta para usar la cuenta, aunque no gastes.
- En **Settings → Usage & Billing**, pon el *spend limit* en **0**. Por defecto no es cero.

## Instalar

```sh
pip install modal
modal setup
python -c "import secrets; print(secrets.token_urlsafe(24))"   # copia lo que sale: es tu llave
modal secret create sala-llave LLAVE=<tu llave>
modal deploy nube/sala.py
```

La primera vez tarda varios minutos. Al final muestra una dirección terminada en `.modal.run`.

En la app: una canción → **⋯ → Motor en la nube**, pega la dirección y la llave, y pulsa **Probar y guardar**. La llave queda solo en ese equipo. No la publiques: quien la tenga gasta tu crédito.

Para quitarlo: `modal app stop sala-de-ensayo`.
