import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

// Conexión con Firebase. Los datos salen del archivo .env (ver .env.example),
// así no quedan escritos en el código.
// Nota: estas claves de una app web no son secretas (viajan al navegador de
// cualquier visitante). Lo que protege los datos son las reglas de Firestore
// (firestore.rules), no ocultar estas claves.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

// Sirve para avisar en pantalla si todavía falta crear el .env.
export const firebaseConfigurado = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

// Solo nos conectamos si hay configuración: sin claves válidas, Firebase
// lanza un error al arrancar y la app quedaría en blanco.
const app = firebaseConfigurado ? initializeApp(firebaseConfig) : null

export const auth = app ? getAuth(app) : null
export const db = app ? getFirestore(app) : null

// Los mails que manda Firebase (recuperar contraseña, verificación) salen en español.
if (auth) auth.languageCode = 'es'

// Emuladores: versiones locales de Auth y Firestore que corren en tu compu.
// Sirven para probar sin tocar los datos reales. Se activan con
// VITE_USAR_EMULADORES=true en el .env y `npm run emuladores` en otra terminal.
if (app && import.meta.env.VITE_USAR_EMULADORES === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
