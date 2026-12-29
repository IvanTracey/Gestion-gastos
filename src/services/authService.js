// Capa de autenticación: el único archivo que habla con Firebase Auth.
// Igual que gastosService, las pantallas no saben qué servicio de login usamos.

import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  doc,
  serverTimestamp,
  setDoc,
  terminate,
  waitForPendingWrites,
} from 'firebase/firestore'
import { auth, db } from '../firebase/config.js'
import { borrarTodosLosDatos } from './datos/cuenta.js'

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

const ESPERA_SUBIDA_MS = 3000

// Cerrar sesión también borra la copia local de los datos (ver firebase/config.js):
// en un celular compartido, la próxima persona no tiene que poder verlos.
export async function cerrarSesion() {
  exigirConfiguracion()
  // Primero esperamos (como mucho 3 segundos) a que se suba lo que quedó
  // guardado solo en el celular, así no se pierde nada si hay señal.
  await Promise.race([waitForPendingWrites(db), new Promise((r) => setTimeout(r, ESPERA_SUBIDA_MS))])
  await signOut(auth)
  await borrarCopiaLocal()
  // La base quedó cerrada: recargamos para empezar de cero en el login.
  window.location.assign('/ingresar')
}

async function borrarCopiaLocal() {
  try {
    // Para borrar la copia local hay que cerrar la base primero.
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch (err) {
    // Puede fallar si la app está abierta en otra pestaña: no impide cerrar sesión.
    console.warn('No se pudo borrar la copia local de los datos', err)
  }
}

// Elimina la cuenta y todos sus datos. No se puede deshacer.
//   1. Se vuelve a pedir la contraseña: si alguien agarra el celular con la
//      sesión abierta, no puede borrar todo. Además, Firebase solo deja
//      eliminar un usuario que ingresó hace poco.
//   2. Primero los datos y recién después el usuario: al revés, los datos
//      quedarían guardados sin nadie que pueda borrarlos.
export async function eliminarCuenta(contrasena) {
  exigirConfiguracion()
  const user = auth.currentUser
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, contrasena))
  } catch (err) {
    if (['auth/invalid-credential', 'auth/wrong-password'].includes(err.code))
      throw new Error('La contraseña no es correcta.', { cause: err })
    throw err
  }
  await borrarTodosLosDatos(user.uid)
  await deleteUser(user)
  await borrarCopiaLocal()
  window.location.assign('/ingresar?cuenta=eliminada')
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
