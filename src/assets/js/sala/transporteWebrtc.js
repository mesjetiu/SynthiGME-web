/**
 * Transporte de la sala por WebRTC: los navegadores se hablan directamente. Para
 * encontrarse usan Trystero (MIT) y relés públicos de Nostr, por los que solo
 * pasa, cifrado, lo necesario para conectar; los mensajes del Synthi no.
 *
 * Se compila aparte (scripts/build.mjs) y sala.js lo carga al entrar en una
 * sala: quien no la use no baja esta librería ni contacta con nadie.
 *
 * @module sala/transporteWebrtc
 * @see /SALA-DISTRIBUIDA.md
 */

/*!
 * Este fichero incluye Trystero (https://github.com/dmotz/trystero) y
 * @noble/secp256k1 (https://github.com/paulmillr/noble-secp256k1).
 *
 * Copyright (c) 2021 Dan Motzenbecker
 *
 * Permission is hereby granted, free of charge, to any person
 * obtaining a copy of this software and associated documentation
 * files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use,
 * copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following
 * conditions:
 *
 * The above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
 * OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
 * HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
 * WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
 * OTHER DEALINGS IN THE SOFTWARE.
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2019 Paul Miller (https://paulmillr.com)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the “Software”), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */

import { joinRoom, getRelaySockets } from 'trystero';

const APP = 'synthigme-web';

/**
 * @param {string} sala - nombre ya normalizado; quien lo sepa, entra
 * @param {{ reles?: string[] }} [opciones] - relés propios, en vez de los públicos
 * @returns el transporte que espera sesion.js, más `senal()` y `ping(canal)`
 */
export function crearTransporte(sala, { reles } = {}) {
  let room = null;
  let accion = null;
  return {
    entrar({ alMensaje, alLlegar, alMarchar, alError }) {
      room = joinRoom({
        appId: APP,
        password: sala,
        // Sin identidad guardada en el navegador: aquí no hay usuarios
        identity: 'none',
        relayConfig: { ...(reles?.length ? { urls: reles } : {}), warnOnRelayFailure: false }
      }, sala);
      accion = room.makeAction('s');
      accion.onMessage((m, { peerId }) => alMensaje(m, peerId));
      room.onPeerJoin(({ peerId }) => alLlegar(peerId), { replay: true });
      room.onPeerLeave(({ peerId }) => alMarchar(peerId));
      room.onError(({ code }) => {
        // El aparato se ha encontrado, pero no hay camino directo hasta él
        if (code === 'peer-connect-failed' || code === 'handshake-failed') alError({ codigo: 'directa' });
      });
    },

    async salir() {
      const r = room;
      room = accion = null;
      await r?.leave();
    },

    enviar(mensaje, canal = null) {
      // Lo que no llegue porque el otro se va lo arregla el siguiente «hola»
      accion?.send(mensaje, canal ? { target: canal } : undefined).catch(() => {});
    },

    /** ¿Hay algún relé con el que encontrarse? */
    senal() {
      return Object.values(getRelaySockets()).some(s => s?.readyState === 1);
    },

    ping: (canal) => room?.ping(canal)
  };
}
