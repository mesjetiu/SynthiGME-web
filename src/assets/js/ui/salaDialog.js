/**
 * Diálogo de la sala: entrar, ver quién está y qué falla, y salir.
 * Los nombres de los demás llegan de fuera: siempre con textContent.
 *
 * @module ui/salaDialog
 */

import { t, onLocaleChange } from '../i18n/index.js';
import { proponerSala } from '../sala/sala.js';
import { abrirDialogo, cerrarDialogo } from './dialogos.js';

const crear = (etiqueta, clase, padre) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  padre?.appendChild(el);
  return el;
};

export class SalaDialog {
  /** @param {import('../sala/sala.js').Sala} sala */
  constructor(sala) {
    this._sala = sala;
    this._crear();
    sala.alCambiar(() => this._pintar());
    onLocaleChange(() => this._pintar());
  }

  get abierto() { return this.overlay.classList.contains('input-dialog-overlay--visible'); }

  abrir() {
    if (this._sala.estado === 'fuera') {
      this._nombre.value = this._sala.nombre || proponerSala();
      this._aparato.value = this._sala.aparato;
    }
    this._pintar();
    this.overlay.classList.add('input-dialog-overlay--visible');
    abrirDialogo('sala', this.overlay, () => this.cerrar());
    this.overlay.setAttribute('aria-hidden', 'false');
    // Sin llevar el foco al campo: en una tablet saldría el teclado encima
    this._modal.focus();
  }

  cerrar() {
    if (!this.abierto) return;
    this.overlay.classList.remove('input-dialog-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'true');
    cerrarDialogo(this.overlay);
  }

  _crear() {
    this.overlay = crear('div', 'input-dialog-overlay');
    this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.addEventListener('click', (e) => { if (e.target === this.overlay) this.cerrar(); });
    this._modal = crear('form', 'input-dialog sala-dialog', this.overlay);
    this._modal.tabIndex = -1;
    this._modal.setAttribute('role', 'dialog');
    this._modal.setAttribute('aria-modal', 'true');
    this._modal.setAttribute('aria-labelledby', 'salaDialogTitle');
    this._modal.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this._sala.estado === 'fuera') this._sala.entrar(this._nombre.value, this._aparato.value);
      else this._sala.salir();
    });
    // Que escribir aquí no dispare los atajos del Synthi
    this._modal.addEventListener('keydown', (e) => e.stopPropagation());

    this._titulo = crear('h2', 'input-dialog__title', this._modal);
    this._titulo.id = 'salaDialogTitle';
    this._campos = crear('div', 'sala-dialog__campos', this._modal);
    this._explica = crear('p', 'sala-dialog__texto', this._campos);
    const campo = (nombre, max) => {
      const fila = crear('label', 'sala-dialog__campo', this._campos);
      const rotulo = crear('span', '', fila);
      const input = crear('input', 'input-dialog__input', fila);
      Object.assign(input, { type: 'text', name: nombre, maxLength: max, autocomplete: 'off', spellcheck: false });
      input.setAttribute('autocapitalize', 'none');
      return [rotulo, input];
    };
    [this._rotuloNombre, this._nombre] = campo('sala', 32);
    this._nombre.required = true;
    [this._rotuloAparato, this._aparato] = campo('aparato', 24);
    this._privacidad = crear('p', 'sala-dialog__texto sala-dialog__nota', this._campos);

    this._dentro = crear('div', '', this._modal);
    this._estado = crear('p', 'sala-dialog__texto sala-dialog__estado', this._dentro);
    this._estado.setAttribute('role', 'status');
    this._lista = crear('ul', 'sala-dialog__lista', this._dentro);
    this._explicaMaestro = crear('p', 'sala-dialog__texto sala-dialog__nota', this._dentro);
    this._btnMaestro = crear('button', 'input-dialog__btn input-dialog__btn--cancel sala-dialog__maestro', this._dentro);
    this._btnMaestro.type = 'button';
    this._btnMaestro.addEventListener('click', () => {
      const maestro = this._sala.maestro();
      if (maestro?.soy) this._sala.ponerCandado(!maestro.candado);
      else this._sala.tomarMaestro();
    });
    this._alcance = crear('p', 'sala-dialog__texto sala-dialog__nota', this._dentro);

    this._aviso = crear('p', 'sala-dialog__texto sala-dialog__aviso', this._modal);
    this._aviso.setAttribute('role', 'alert');

    const botones = crear('div', 'input-dialog__buttons', this._modal);
    this._btnCerrar = crear('button', 'input-dialog__btn input-dialog__btn--cancel', botones);
    this._btnCerrar.type = 'button';
    this._btnCerrar.addEventListener('click', () => this.cerrar());
    this._btnAccion = crear('button', 'input-dialog__btn input-dialog__btn--confirm', botones);
    this._btnAccion.type = 'submit';
    crear('i', 'sala-dialog__mas', botones).setAttribute('aria-hidden', 'true');
    this._modal.addEventListener('scroll', () => this._mirarSiHayMas(), { passive: true });
    window.addEventListener('resize', () => this._mirarSiHayMas());
    document.body.appendChild(this.overlay);
  }

  _pintar() {
    const { estado, aviso, nombre, aparato } = this._sala;
    const fuera = estado === 'fuera';
    const otros = this._sala.aparatos();
    this._titulo.textContent = fuera ? t('sala.title') : t('sala.titleIn', { sala: nombre });
    this._campos.hidden = !fuera;
    this._dentro.hidden = fuera;
    this._explica.textContent = t('sala.explain');
    this._rotuloNombre.textContent = t('sala.name');
    this._rotuloAparato.textContent = t('sala.device');
    this._aparato.placeholder = t('sala.device.placeholder');
    this._privacidad.textContent = t('sala.privacy');
    this._alcance.textContent = t('sala.scope');
    this._btnCerrar.textContent = t('sala.close');
    this._btnAccion.textContent = t(fuera ? 'sala.join' : 'sala.leave');
    // Dentro, lo normal es volver a tocar: se resalta cerrar, no salir
    this._btnCerrar.classList.toggle('input-dialog__btn--confirm', !fuera);
    this._btnCerrar.classList.toggle('input-dialog__btn--cancel', fuera);
    this._btnAccion.classList.toggle('input-dialog__btn--confirm', fuera);
    this._btnAccion.classList.toggle('input-dialog__btn--cancel', !fuera);

    if (estado === 'entrando') this._estado.textContent = t('sala.status.joining');
    else if (!otros.length) this._estado.textContent = t('sala.status.waiting');
    else this._estado.textContent = t('sala.status.connected');

    this._lista.replaceChildren();
    const maestro = estado === 'dentro' ? this._sala.maestro() : null;
    this._btnMaestro.hidden = this._explicaMaestro.hidden = !maestro;
    if (maestro) {
      const { soy, candado } = maestro;
      const aLaVista = soy || otros.some(o => o.maestro);
      this._btnMaestro.textContent = t(soy ? (candado ? 'sala.master.unlock' : 'sala.master.lock') : 'sala.master.take');
      this._btnMaestro.disabled = !soy && candado;
      this._explicaMaestro.textContent = [t('sala.master.explain'), candado && t(soy ? 'sala.master.lockedHere' : 'sala.master.locked'),
        !aLaVista && t('sala.master.far')].filter(Boolean).join(' ');
      const rotulo = t('sala.master') + (candado ? ' 🔒' : '');
      const fila = (texto, nota, clase) => {
        const li = crear('li', clase, this._lista);
        crear('span', '', li).textContent = texto;
        if (nota) crear('small', '', li).textContent = nota;
      };
      fila(aparato || t('sala.device.unnamed'), [t('sala.device.this'), soy && rotulo].filter(Boolean).join(' · '), soy ? 'sala-dialog__es-maestro' : '');
      for (const o of otros) {
        const mal = o.otraVersion ? t('sala.device.otherVersion') : o.callado ? t('sala.device.silent') : '';
        fila(o.nombre || t('sala.device.unnamed'), [mal, o.maestro && rotulo].filter(Boolean).join(' · '),
          mal ? 'sala-dialog__mal' : o.maestro ? 'sala-dialog__es-maestro' : '');
      }
    }
    this._aviso.textContent = aviso ? t(`sala.warn.${aviso}`) : '';
    this._aviso.hidden = !aviso;
    this._mirarSiHayMas();
  }

  /** Con la pantalla baja no cabe entero: que se note que debajo de los botones hay más */
  _mirarSiHayMas() {
    const { scrollHeight, scrollTop, clientHeight } = this._modal;
    this._modal.classList.toggle('hay-mas', scrollHeight - scrollTop - clientHeight > 8);
  }
}
