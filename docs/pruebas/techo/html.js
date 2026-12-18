// Prueba de techo del HTML: cada pieza del mueble es un <img> (un mapa de
// bits), colocado con la geometría de la aplicación; el pupitre, con la misma
// perspective() rotateX(). Nada vivo. Mover y ampliar es cambiar el transform
// del contenedor, una vez por fotograma.
//
// ?capas=img (por defecto): cada imagen en su capa del compositor (will-change).
// ?capas=mundo: solo el contenedor.   ?capas=no: sin will-change en ningún sitio.
import { montar } from './comun.js';

const f3 = (v) => (Math.round(v * 1000) / 1000).toString();

montar({
  nombre: 'HTML',
  async crearPintor({ escena, parametros }) {
    const mundo = document.getElementById('mundo');
    const capas = ['img', 'mundo', 'no'].includes(parametros.get('capas')) ? parametros.get('capas') : 'img';
    mundo.classList.add(`capas-${capas}`);
    mundo.style.width = `${f3(escena.ancho)}px`;
    mundo.style.height = `${f3(escena.alto)}px`;
    const imagenes = new Map();
    for (const p of escena.piezas) {
      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.decoding = 'sync';
      img.style.left = `${f3(p.x)}px`;
      img.style.top = `${f3(p.y)}px`;
      img.style.width = `${f3(p.w)}px`;
      img.style.height = `${f3(p.h)}px`;
      if (p.plano === 'pupitre') {
        const { ox, oy, grados, perspectiva } = escena.pupitre;
        img.style.transformOrigin = `${f3(ox - p.x)}px ${f3(oy - p.y)}px`;
        img.style.transform = `perspective(${perspectiva}px) rotateX(${grados}deg)`;
      }
      mundo.appendChild(img);
      imagenes.set(p.id, img);
    }
    return {
      info: `capas: ${capas} · ${escena.piezas.length} imágenes`,
      redimensionar() {},
      pintar(est) {
        mundo.style.transform = `translate3d(${f3(est.x)}px, ${f3(est.y)}px, 0) scale(${est.s.toFixed(6)})`;
      },
      /** Baja y descodifica la imagen fuera de la página; ponerla después es inmediato. */
      async cargar(pieza, nivel) {
        const url = pieza.niveles[nivel].f;
        const previa = new Image();
        previa.src = url;
        await previa.decode();
        return {
          aplicar() {
            imagenes.get(pieza.id).src = url;
          }
        };
      }
    };
  }
}).catch((e) => {
  document.getElementById('contador').textContent = `No se pudo montar: ${e.message}`;
});
