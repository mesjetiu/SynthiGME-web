# Probar el multicanal en la aplicación de verdad

Abre la aplicación con un PipeWire de prueba, aparte del sistema, en una máquina sin tarjeta ni pantalla. Lo medido está en `MULTICANAL-WEB.md`.

Hace falta una carpeta de trabajo con los paquetes desempaquetados en `pw/` (`apt-get download` de `pipewire`, `pipewire-bin`, `pipewire-pulse`, `libpipewire-0.3-0t64`,
`libpipewire-0.3-modules`, `libspa-0.2-modules`, `wireplumber`, `libwireplumber-0.4-0`, `liblua5.4-0`, `pulseaudio-utils` y `libpulse0`, y `dpkg -x` de cada uno; no se instala nada), y en
la raíz del repo `dist-app`, o un enlace de ese nombre a `src`.

    BANCO=~/trabajo/multicanal; . design/multicanal/aplicacion/banco.sh
    arranca                  # el PipeWire de prueba y dos tarjetas
    conapp                   # abre en multicanal, y dice modo, tomas y enlaces; al salir, lo que queda
    conapp design/multicanal/aplicacion/tonos.mjs      # un tono por salida y continua; se lee con tonos.py
    conapp design/multicanal/aplicacion/entradas.mjs   # ida y vuelta por las doce entradas de INPUT y RETURN
    conapp design/multicanal/aplicacion/cables.mjs     # la regleta: programas que se abren y se cierran, unir, quitar y recordar
    MIN=12 conapp design/multicanal/aplicacion/largo.mjs   # cortes en doce minutos
    para

`cables.mjs` se pasa **dos veces seguidas**: la segunda comprueba que lo elegido vuelve al abrir. `env/pw-dump` es el del paquete, para que la aplicación lo encuentre.
