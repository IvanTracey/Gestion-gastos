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
    Icons.jsx            Íconos SVG
  pages/                 Una pantalla por archivo: Inicio, Movimientos, A pagar, Ajustes
  firebase/config.js     Conexión con Firebase (lee el .env)
  services/
    gastosService.js     Capa de datos: el único archivo que habla con Firestore
    calculos.js          Saldo, totales por categoría y pendientes (funciones puras)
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
