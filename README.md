# SynthiGME

**Un Synthi 100 entero, en el navegador.** El de Cuenca: el último que se construyó.

<p align="center">
  <a href="https://mesjetiu.github.io/SynthiGME-web/">
    <img src="design/portada/general.jpg" alt="El Synthi 100 de Cuenca tal como se ve en la web: el armario con sus paneles, las dos matrices de pines en el pupitre y el teclado doble delante, entre dos altavoces" width="900">
  </a>
</p>

<h3 align="center"><a href="https://mesjetiu.github.io/SynthiGME-web/">Abrir el Synthi →</a></h3>

<p align="center">Gratis y libre, sin registrarse ni instalar nada. En el ordenador, la tableta o el móvil.</p>

*In English: a free, open-source emulation of the EMS Synthi 100 at the Gabinete de Música Electroacústica in Cuenca, Spain, the last one ever built. It runs in your browser, in seven languages. [Open it](https://mesjetiu.github.io/SynthiGME-web/); the guided tutorials are in Spanish for now.*

## Qué es esto

El Synthi 100 es un sintetizador del tamaño de un armario. Lleva doce osciladores, ocho filtros, un secuenciador y dos teclados, y todo se une sin cables, clavando pines en dos tableros de 60 por 60 agujeros. EMS lo sacó en Londres en 1971. Se hacían por encargo, casi siempre para instituciones, y hasta 1979 salieron unos treinta.

El último se hizo para Cuenca. Es de 1982, y aquí está el instrumento completo, para que lo pueda tocar cualquiera: los siete paneles, el osciloscopio, los teclados y hasta la llave de encender.

Cada módulo se ha programado leyendo los planos de esta máquina, y eso se nota al tocarlo: los filtros se ponen a cantar solos si los fuerzas, los colores de los pines dejan pasar más o menos señal, y **nada suena hasta que lo conectas**.

## Tócalo

1. [Abre el Synthi](https://mesjetiu.github.io/SynthiGME-web/) y **gira la llave**, que brilla abajo a la derecha del armario. Está apagado, como estaría el de verdad.
2. **Doble clic** sobre un panel para acercarte, y otra vez para volver. Con el dedo, doble toque; en el móvil, mejor en horizontal.
3. Si no sabes por dónde empezar, [haz sonar un oscilador](https://mesjetiu.github.io/SynthiGME-web/?tutorial=primer-sonido): son unos tres minutos, paso a paso.

¿Solo quieres oírlo? Estos ya vienen montados:

- [Grillos](https://mesjetiu.github.io/SynthiGME-web/?sonido=grillos) y [Viento](https://mesjetiu.github.io/SynthiGME-web/?sonido=viento), que suenan solos.
- [Una campana](https://mesjetiu.github.io/SynthiGME-web/?sonido=campana), para tocarla con el teclado.
- [Del pulso a la nota](https://mesjetiu.github.io/SynthiGME-web/?demo=del-pulso-a-la-nota), una demostración en la que los mandos se mueven solos.

Funciona en las versiones recientes de Chrome, Edge, Firefox y Safari. En el iPhone, si no oyes nada, mira que no esté puesto el interruptor de silencio.

## Aprender con él

<p align="center">
  <img src="design/portada/tutorial.jpg" alt="Un tutorial en marcha: una tarjeta explica el paso y el mando que hay que mover aparece señalado en el panel" width="900">
</p>

En ☰ › **Aprender** hay más de sesenta tutoriales, por ahora en español. Una tarjeta te dice qué mover, el mando se ilumina y lo haces tú, sobre el propio instrumento. Empiezan por qué es un sonido y llegan al secuenciador, pasando por los filtros, las envolventes y cómo hacer que un oscilador [cante la nota que cantas tú](https://mesjetiu.github.io/SynthiGME-web/?tutorial=canta-la-nota). Al final hay tres pequeñas obras que se montan desde cero, como [Viento y mar](https://mesjetiu.github.io/SynthiGME-web/?tutorial=viento-y-mar).

Casi todos se apoyan en los manuales de la época y en lo que se ha investigado sobre EMS, y dicen de dónde sale cada dato.

**Si das clase**: cada tutorial y cada sonido tiene su enlace, como los de esta página, y puedes mandar justo el que toca. Y con ☰ › **Sala**, varios aparatos en la misma Wi-Fi mueven un solo Synthi: uno en los osciladores, otro en los filtros.

## Lo que el de verdad no podía hacer

- **Guardar** lo que has montado, y deshacer. Lo que dejes a medias, te lo ofrece al volver.
- **Grabar** lo que suena, o grabar *lo que tocas* y ver después cómo los mandos lo repiten.
- **Enseñarte por dónde va la señal**, y decirte, en «Cómo está el Synthi», qué hace cada módulo y si le llega algo.
- **MIDI**: pulsación larga o clic derecho sobre un mando, y lo mueves con tu controlador.

Todo esto, los atajos de teclado y qué hace cada módulo, en la **[ayuda](AYUDA.md)**.

Hay también una aplicación para Linux y Windows, con más salidas y entradas en Linux, y otra para Android en pruebas. **Todavía no hay descargas**: de momento hay que compilarlas ([escritorio](DEVELOPMENT.md), [Android](capacitor/LEEME.md)).

## El instrumento de Cuenca

<p align="center">
  <img src="module_research/mueble/fotos/00_conjunto.jpg" alt="Fotografía del Synthi 100 de Cuenca en 2019, con el osciloscopio fuera de su hueco, encima del armario" width="700"><br>
  <em>El de verdad, en 2019. El osciloscopio, encima del armario y no en su hueco.</em>
</p>

En abril de 1983 abrió en Cuenca el **Gabinete de Música Electroacústica**, el primer centro público de España dedicado a enseñar y crear esta música. Este Synthi era su gran instrumento. Por allí pasaron Luis de Pablo, Cristóbal Halffter, Horacio Vaggione o Gabriel Brnčić.

El Gabinete cerró en 2006, y el Synthi quedó almacenado. Diez años después lo rescató la **[Universidad de Castilla-La Mancha](https://www.uclm.es/)**, que lo custodia en su campus de Cuenca, y **[Fuzzy Gab](https://fuzzygab.uclm.es/)**, el grupo de investigación de su Facultad de Bellas Artes, [lo ha restaurado](https://fuzzygab.uclm.es/restauracion-synthi-100/). Desde 2020 vuelve a sonar.

Este proyecto es parte de ese trabajo. El instrumento está en una sala de la Universidad, y así lo puede tocar quien no llega hasta ella. La historia completa se cuenta dentro, con sus enlaces: [El Gabinete de Cuenca](https://mesjetiu.github.io/SynthiGME-web/?tutorial=el-gabinete-de-cuenca) y [De Londres a Cuenca](https://mesjetiu.github.io/SynthiGME-web/?tutorial=de-londres-a-cuenca).

### De dónde viene este programa

Empezó en noviembre de 2019 como trabajo final del máster en Arte Sonoro de la Universitat de Barcelona, escrito en SuperCollider. De ahí el nombre, que se contiene a sí mismo: **GME** es el Gabinete, y también *GME Modular Emulator*. [Aquel programa](https://github.com/mesjetiu/SynthiGME) sigue disponible. A finales de 2025 se empezó de nuevo para el navegador, para que nadie tuviera que instalar nada.

## ¿Se parece al de verdad?

Lo que manda es el **manual técnico de 1982**, con los planos de la máquina de Cuenca. En diciembre de 2026 se comprobó cada módulo contra ellos, y lo que se encontró está escrito en [module_research/](module_research/README.md).

Queda por contestar lo que los papeles no dicen: cómo son los muelles de la reverberación, a qué nivel recorta el eco, dónde quedaron algunos ajustes. Ahí se ha puesto lo más razonable, y [está apuntado](QUE-FALTA.md) para mirarlo delante del aparato.

Los manuales tienen derechos de autor y no están en este repositorio.

## Echa una mano

El instrumento está entero, pero lo ha tocado poca gente. Lo que más ayuda ahora:

- **Que lo toques y nos digas qué falla**, y en qué aparato y navegador: en las [incidencias](https://github.com/mesjetiu/SynthiGME-web/issues), en el [grupo de Telegram](https://t.me/synthigme) o por correo, synthigme@academiadeorgano.com.
- **Si conociste el Gabinete o has tocado un Synthi 100**, cuéntanos en qué no se parece.
- **Si das clase con él**, qué te ha faltado.
- **Si programas**: es JavaScript sin frameworks, con el sonido en AudioWorklets. Empieza por [DEVELOPMENT.md](DEVELOPMENT.md); cómo está hecho por dentro, en [ARCHITECTURE.md](ARCHITECTURE.md); y qué sigue, en la [hoja de ruta](HOJA-DE-RUTA.md). Para manejarlo desde otros programas, [OSC](OSC.md) y [multicanal](MULTICHANNEL.md).

## Citarlo

> Guerra Parra, Carlos Arturo. *SynthiGME: emulación del Synthi 100 del Gabinete de Música Electroacústica de Cuenca* [programa]. https://mesjetiu.github.io/SynthiGME-web/

Añade la versión, que está en ☰ › Ajustes › Acerca de, y la fecha en que lo usaste.

## Financiación

Este proyecto ha sido desarrollado con financiación pública. Subvencionado por:

<p align="center">
  <img src="resources/funding/funding-logos.jpg" alt="Subvencionado por: Cofinanciado por la Unión Europea, Ministerio de Hacienda y Función Pública, Fondos Europeos, Castilla-La Mancha" width="700">
</p>

<p align="center">
  <img src="resources/funding/uclm-fuzzygab.jpg" alt="Universidad de Castilla-La Mancha (UCLM) – Fuzzy Gab" width="700">
</p>

## Licencia y Créditos

Este proyecto es software libre: se distribuye bajo la **[GNU General Public
License, versión 3 o posterior](LICENSE)** (GPL-3.0-or-later), la misma familia
de licencia que el proyecto original en SuperCollider. Cualquier versión
modificada que se distribuya debe seguir siendo libre y con su código
disponible.

Las versiones publicadas hasta la 0.8.0 y el código anterior al 10 de
diciembre de 2026 se distribuyeron con licencia MIT.

- **Autoría y Desarrollo**: Carlos Arturo Guerra Parra.
- **Diseño de iconos**: Sylvia Molina Muro (con la misma licencia que el resto del proyecto).

Basado en la investigación y el proyecto original en SuperCollider: [SynthiGME](https://github.com/mesjetiu/SynthiGME).
