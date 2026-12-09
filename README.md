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
- `npm run test:reglas`: tests de las reglas de seguridad de Firestore. Levantan los emuladores locales de Firebase, así que necesitan **Java** instalado.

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
    Layout.jsx           Estructura común: contenido + barra inferior + panel de carga
    BottomNav.jsx        Barra inferior con el botón "+"
    BottomSheet.jsx      Panel que sube desde abajo
    RutaProtegida.jsx    Manda al login si no hay sesión
    SoloInvitados.jsx    Login y registro: si ya hay sesión, manda a la app
    Icons.jsx            Íconos SVG
  pages/                 Una pantalla por archivo (Inicio, Movimientos, A pagar, Ajustes, Ingresar, Registro...)
  context/               Sesión compartida con toda la app (AuthProvider + useAuth)
  firebase/config.js     Conexión con Firebase (lee el .env) y emuladores
  services/
    authService.js       Login, registro, recuperar contraseña y cerrar sesión
    gastosService.js     Capa de datos: el único archivo que habla con Firestore
    calculos.js          Saldo, totales por categoría y pendientes (funciones puras)
    calculos.test.js     Tests de los cálculos
tests/reglas.test.js     Tests de las reglas de seguridad (con emuladores)
firestore.rules          Reglas de seguridad: cada usuario accede solo a sus datos
firebase.json            Configuración de Hosting y Firestore
```

## Publicar las reglas de seguridad

Con la [CLI de Firebase](https://firebase.google.com/docs/cli) instalada y logueada:

```
firebase use --add            # elegí tu proyecto
firebase deploy --only firestore:rules
```

Nunca dejes la base en "modo prueba".
