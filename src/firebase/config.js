import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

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
