# Gestión de gastos

App para registrar gastos e ingresos, ver en qué se va la plata y saber si llegás a fin de mes. Es una PWA (web instalable en el celular) hecha con React, pensada primero para celular.

## Tecnologías

- **Vite + React**: base de la app.
- **React Router**: navegación entre pantallas.
- **vite-plugin-pwa**: genera el manifest y el service worker para que se pueda instalar.
- **Firebase**: Firestore (base de datos), Authentication (login) y Hosting (publicación), en el plan gratuito.

## Cómo correrla

1. Instalá las dependencias: `npm install`
2. Copiá `.env.example` como `.env` y completalo con los datos de tu app web de Firebase.
3. Levantá el servidor de desarrollo: `npm run dev`
4. Para probar la versión instalable: `npm run build` y después `npm run preview`.

## Tests

- `npm test`: tests de los cálculos (saldo, totales por categoría, pendientes). No necesitan nada más.
- `npm run test:reglas`: tests de las reglas de seguridad de Firestore. Levantan los emuladores locales de Firebase, así que necesitan **Java 25 o más nuevo** instalado.

### Revisión automática (GitHub Actions)

En cada PR y en cada push a `main`, GitHub corre solo el lint, los tests, el build y los tests de reglas (`.github/workflows/revision.yml`). El resultado aparece en el PR como ✓ o ✗; tocando "Details" se ve en qué paso falló. Mergear solo con ✓.

## Emuladores

Los emuladores son versiones locales de Auth y Firestore, para probar sin tocar los datos reales.

1. En una terminal: `npm run emuladores`
2. En el `.env`, poné `VITE_USAR_EMULADORES=true`
3. En otra terminal: `npm run dev`

## Estructura

```
src/
  main.jsx               Punto de entrada: monta React y el router
  App.jsx                Mapa de rutas (qué pantalla va en cada dirección)
  index.css              Estilos globales (mobile first)
  components/
    Layout.jsx           Estructura común: contenido + barra inferior + panel de carga + aviso "Deshacer"
    BottomNav.jsx        Barra inferior con el botón "+"
    BottomSheet.jsx      Panel que sube desde abajo
    FormularioMovimiento.jsx  Carga rápida de gastos e ingresos (y edición, con `original`)
    CrearOpcion.jsx      Crear una categoría o subcategoría sin salir del formulario
    CrearMedioPago.jsx   Crear un medio de pago sin salir del formulario
    Opciones.jsx         Chips, control segmentado y bloques del formulario
    Toast.jsx            Aviso flotante ("Gasto guardado · Deshacer")
    FilaMovimiento.jsx   Una fila de la lista de movimientos
    DetalleMovimiento.jsx  Detalle de un movimiento, con borrar
    EditarMedioPago.jsx  Editar nombre y fechas de cierre/vencimiento de un medio
    ElegirFecha.jsx      Hoy | Ayer | Otra (sin fechas futuras)
    MarcarPagado.jsx     Confirmar el pago o cobro de algo agendado
    FilaPendiente.jsx    Una fila de la Agenda
    ListaPorMes.jsx      Lista de la Agenda (A pagar / A cobrar) agrupada por mes
    ConfirmarResumen.jsx Confirmar un resumen con el del banco antes de pagarlo
    CuotasQueVienen.jsx  Agenda → Tarjetas: lo comprometido en cuotas en los próximos resúmenes
    DiferenciaResumen.jsx "¿Qué fue la diferencia?" (gasto que faltaba, cargos, descuento…)
    Proyeccion.jsx       "Fin de {mes}: te quedaría $ X" de la Agenda
    Filtros.jsx          Panel de filtros de Movimientos (tipo, categoría, medio)
    EditarCategoria.jsx  Renombrar, color, subcategorías y quitar una categoría
    ElegirSugeridas.jsx  Marcar/desmarcar las categorías sugeridas
    QuitarOpcion.jsx     "Quitar": cuenta usos y borra (sin usos) o archiva (con usos)
    RutaProtegida.jsx    Manda al login si no hay sesión
    SoloInvitados.jsx    Login y registro: si ya hay sesión, manda a la app
    Icons.jsx            Íconos SVG
  pages/                 Una pantalla por archivo (Inicio, Movimientos, Agenda, Ajustes, Categorias, MediosPago, ElegirCategorias, Ingresar, Registro...)
  context/               Datos compartidos con toda la app:
                           AuthProvider + useAuth   → la sesión
                           DatosProvider + useDatos → categorías, medios de pago y perfil, en vivo
                           AvisosProvider + useAvisos → avisos flotantes en cualquier pantalla
  firebase/config.js     Conexión con Firebase (lee el .env) y emuladores
  hooks/                 useHoy, useResumenes, useConexion, useBorrarMovimiento
  services/
    authService.js       Login, registro, recuperar contraseña y cerrar sesión
    cuotas.js            Compras en cuotas: valor de cada cuota, fechas y cuotas que vienen
    gastosService.js     Capa de datos: junta todo lo de datos/ (las pantallas importan de acá)
    datos/               Lo único que habla con Firestore, por tema:
      base.js              rutas, ids nuevos y conversión de documentos
      cuenta.js            bienvenida, documento del usuario y descarga de datos
      movimientos.js       crear, editar, borrar, marcar pagado, saldo, ajustes y compras en cuotas
      categorias.js        categorías, subcategorías y contarUsos
      mediosPago.js        medios de pago
      periodos.js          fechas de las tarjetas, confirmar y pagar el resumen
    calculos.js          Saldo, impactoSaldo, totales por categoría y pendientes (funciones puras)
    formato.js           Montos ("12.500,50") y fechas al estilo argentino
    opciones.js          Orden de las opciones del formulario y detección de duplicados
    sugeridos.js         Categorías y medio de pago que se crean al entrar por primera vez
    presentacion.js      Cómo se muestra un movimiento (título, detalle, signo del monto)
    *.test.js            Tests de las funciones puras
tests/reglas.test.js     Tests de las reglas de seguridad (con emuladores)
firestore.rules          Reglas de seguridad: cada usuario accede solo a sus datos
.github/workflows/       Revisión automática en cada PR (GitHub Actions)
firebase.json            Configuración de Hosting y Firestore
```

## Respaldo de tus datos

Hay dos formas, y conviene usar las dos:

- **Desde la app**: Ajustes → Descargar mis datos → "Todo". Es un Excel con resumen por mes, por categoría y el detalle
  de los movimientos. La app te recuerda hacerlo si pasó más de un mes.
- **Desde tu PC**: `npm run respaldo`. Pide tu email y contraseña y baja **todo** lo de tu cuenta (movimientos,
  categorías con sus colores y subcategorías, medios de pago) a `respaldos/respaldo-AAAA-MM-DD-HHMM.json`. Usa las
  mismas reglas que la app (solo lee tus datos) y funciona en el plan gratuito. La carpeta `respaldos/` no se sube a
  git porque tiene datos personales: guardá una copia en otro lado.

  Al terminar muestra un resumen para comprobar que está completo: cuántos movimientos hay y desde cuándo, y el
  **Disponible** y el **gastado este mes** según el respaldo, que tienen que coincidir con el Inicio de la app. Para
  revisar un respaldo viejo: `npm run respaldo:ver -- respaldos/respaldo-AAAA-MM-DD-HHMM.json`.

Las copias automáticas de Firestore requieren el plan Blaze; por eso, por ahora, el respaldo es manual.

## Publicar las reglas de seguridad

Las reglas de `firestore.rules` **no se aplican solas**: cada vez que las cambiás hay que subirlas. Si no, Firestore sigue usando las anteriores y la app puede fallar con *Missing or insufficient permissions* (por ejemplo, el panel del "+" muestra "No se pudieron cargar tus datos").

La CLI de Firebase viene con el proyecto (`npm install`), pero no queda instalada en toda la compu: por eso `firebase` solo da "no se encuentra el comando" y hay que usar `npx firebase ...` o los scripts de npm.

1. La primera vez, iniciá sesión (abre el navegador): `npx firebase login`
2. Subí las reglas: `npm run deploy:reglas`

El proyecto a usar está en `.firebaserc`. Nunca dejes la base en "modo prueba": vence a los 30 días y después rechaza todo.

## Publicar la app (Firebase Hosting)

Publicar es armar la versión final (`vite build` → carpeta `dist/`) y subirla a Firebase Hosting. Queda en
`https://<proyecto>.web.app` (el proyecto está en `.firebaserc`), con HTTPS, lista para abrir e instalar en el celular.
Mergear un PR **no** la actualiza: hay que publicar.

- `npm run deploy:app`: publica la **versión principal**. Solo deja hacerlo desde `main`, sin cambios sin commitear.
- `npm run deploy:prueba`: publica una **versión de prueba** desde cualquier rama, en un link aparte que vence a los 7
  días. La principal no se toca. Sirve para probar un PR en el celular antes de mergearlo.

Los dos corren antes `scripts/verificar-publicacion.mjs`, que frena la publicación si faltan las claves de Firebase o
si `VITE_USAR_EMULADORES` está en `true` (la app publicada no andaría). Al terminar, Firebase muestra el link.

### Rutina después de mergear

1. `git checkout main` y `git pull`
2. Si el PR cambió reglas: `npm run deploy:reglas` (siempre **antes** de publicar la app: la app nueva necesita sus
   reglas)
3. `npm run deploy:app`

En el celular, la app baja la versión nueva por detrás y muestra **"Hay una versión nueva · Actualizar"**. Si no lo
tocás, se actualiza cuando la cerrás del todo y la volvés a abrir. Al pie de Ajustes figura la versión que estás usando
(fecha y commit).

### Instalarla en el celular

Abrí el link en Chrome → menú ⋮ → **Instalar app** (o "Agregar a la pantalla principal"). En iPhone: Safari →
Compartir → "Agregar a inicio".

### Desde Codespaces

1. Las claves: como el `.env` no está en el repo, cargalas como secretos (Settings → Secrets and variables →
   **Codespaces**, una por cada línea de `.env.example` con el mismo nombre) y reiniciá el Codespace.
2. `npm install` (la primera vez en cada Codespace).
3. Iniciá sesión en Firebase: `npx firebase login --no-localhost`. Te da un link: abrilo, elegí tu cuenta de Google,
   copiá el código que aparece y pegalo en la terminal. Queda guardado mientras exista ese Codespace.
4. Seguí la rutina de arriba.
