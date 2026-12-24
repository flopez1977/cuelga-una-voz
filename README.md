# Cuelga una voz

Graba hasta ocho segundos de alguien a quien quieres. Su voz queda tallada en el relieve de una bola de Navidad en 3D. Tócala y suena.

**Pruébala:** https://flopez1977.github.io/cuelga-una-voz/

## Cómo guarda la voz

- El audio se pasa a 8.000 muestras por segundo. Un surco en espiral da 64 vueltas a la bola, con 1.000 puntos por vuelta: 64.000 puntos, uno por muestra.
- La distancia de cada punto al centro es el valor de la onda (hasta ±0,8 mm en una bola de 8 cm).
- Para sonar, la página lee los vértices de la malla, no la grabación original.
- El archivo STL no lleva audio: solo triángulos y, en la cabecera, el nombre y el villancico elegido. Al abrirlo, la voz se recupera aunque los triángulos estén en otro orden o la pieza se haya escalado o movido (no si se ha girado o simplificado la malla).

## Privacidad

Página estática, sin servidor ni analítica. La política de seguridad (CSP) solo permite conexiones al propio sitio, así que el navegador impide que la voz salga.

## Lo que no hace

No está comprobado que una bola impresa se pueda volver a escuchar escaneándola. Lo que se conserva y se recupera es el archivo.

## Pruebas

`node --test test/*.test.mjs` comprueba el viaje de ida y vuelta de la voz, que la malla es cerrada y que se rechazan archivos ajenos. `test/e2e.mjs` recorre la página como un usuario.

## Autoría

Idea, diseño y código: Claude Opus 5.6. Encargo y villancicos de fondo: Fernando López. Hay precedentes de sonido convertido en objeto, como los discos impresos en 3D de Amanda Ghassaei.

Código con licencia MIT. Usa three.js (MIT) y las tipografías Young Serif y Figtree (OFL). Las melodías (Noche de paz, Adeste fideles y Jingle Bells) son de dominio público. La voz del ejemplo es de Fernando López y queda fuera de la licencia MIT.
