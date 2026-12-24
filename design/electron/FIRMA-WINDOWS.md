# Firmar el instalador de Windows (sin decidir)

Sin firma, Windows avisa de que el programa es de origen desconocido y algunos equipos lo bloquean del todo. Hay dos maneras: pagar un certificado, o pedírselo a
[SignPath Foundation](https://signpath.org/), que firma gratis proyectos libres. La solicitud la hace el autor, a su nombre. Lo que piden sus
[condiciones](https://signpath.org/terms.html) (leídas el 24-dic-2026):

1. **Licencia libre en todo lo que va dentro.** El código es GPL-3.0, pero las tres fuentes Microgramma de `src/assets/fonts/` no son libres: habría que cambiarlas o preguntarles antes.
2. **Una versión ya publicada**, con sus instaladores: hoy no hay ninguna para descargar. Primero, una release sin firmar.
3. **Que se compile sola desde el código público** (GitHub Actions o parecido), no desde un ordenador propio. Hoy el repositorio no tiene ninguna.
4. **Verificación en dos pasos** en GitHub y en SignPath.
5. **Un apartado «Code signing policy»** en la portada del repositorio: la frase «Free code signing provided by SignPath.io, certificate by SignPath Foundation», quién escribe, revisa y aprueba (puede ser la misma persona), y qué datos envía el programa.
6. **Pedirlo** en <https://signpath.org/apply.html>. Miran que el proyecto sea conocido y esté vivo, y pueden decir que no.
7. Concedido, cada versión **se aprueba a mano** en su web. En Windows el editor que se ve es «SignPath Foundation».
