// Capa de autenticación: el único archivo que habla con Firebase Auth.
// Igual que gastosService, las pantallas no saben qué servicio de login usamos.

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase/config.js'

function exigirConfiguracion() {
  if (!auth) throw new Error('Falta configurar Firebase (archivo .env).')
}

// Avisa cada vez que alguien inicia o cierra sesión. Firebase recuerda la
// sesión en el navegador, así que al volver a abrir la app sigue logueado.
export function escucharSesion(alCambiar) {
  if (!auth) {
    alCambiar(null)
    return () => {}
  }
  return onAuthStateChanged(auth, alCambiar)
}

export async function registrar({ nombre, email, contrasena }) {
  exigirConfiguracion()
  const { user } = await createUserWithEmailAndPassword(auth, email, contrasena)

  // displayName: el nombre visible, guardado en la cuenta de Firebase.
  await updateProfile(user, { displayName: nombre })

  // Documento del usuario en Firestore (nombre visible y últimos valores usados).
  // No esperamos (sin await) a que el servidor confirme: Firestore lo guarda
  // primero en el celular y lo sube cuando hay conexión. Así el registro no se
  // traba si la señal es mala.
  setDoc(doc(db, 'users', user.uid), { nombre, creadoEn: serverTimestamp() }, { merge: true }).catch((e) =>
    console.error('No se pudo crear el documento del usuario', e),
  )

  // Mail para verificar la dirección. No bloquea el uso de la app.
  sendEmailVerification(user).catch(() => {})

  return user
}

export async function iniciarSesion({ email, contrasena }) {
  exigirConfiguracion()
  const { user } = await signInWithEmailAndPassword(auth, email, contrasena)
  return user
}

export async function cerrarSesion() {
  exigirConfiguracion()
  await signOut(auth)
}

export async function recuperarContrasena(email) {
  exigirConfiguracion()
  await sendPasswordResetEmail(auth, email)
}

// Firebase devuelve códigos de error en inglés ("auth/wrong-password").
// Los traducimos a mensajes que el usuario entienda.
const MENSAJES = {
  'auth/invalid-email': 'El email no es válido.',
  'auth/missing-email': 'Ingresá tu email.',
  'auth/missing-password': 'Ingresá tu contraseña.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese email. Probá iniciar sesión.',
  'auth/weak-password': 'La contraseña tiene que tener al menos 6 caracteres.',
  // Por seguridad, Firebase ya no distingue "no existe el usuario" de
  // "contraseña incorrecta": así nadie puede averiguar qué emails están registrados.
  'auth/invalid-credential': 'Email o contraseña incorrectos.',
  'auth/wrong-password': 'Email o contraseña incorrectos.',
  'auth/user-not-found': 'Email o contraseña incorrectos.',
  'auth/user-disabled': 'Esta cuenta está deshabilitada.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
  'auth/network-request-failed': 'No hay conexión. Revisá tu internet y probá de nuevo.',
}

export function mensajeDeError(error) {
  return MENSAJES[error?.code] ?? error?.message ?? 'Algo salió mal. Probá de nuevo.'
}
