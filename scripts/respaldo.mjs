// Copia de seguridad completa de TU cuenta, en un archivo JSON en tu PC.
//   npm run respaldo
//
// Entra con tu email y contraseña (como en la app) y baja todo lo tuyo:
// documento del usuario, movimientos, categorías, medios de pago, períodos y fijos. Usa las
// mismas reglas de seguridad que la app: solo puede leer tus datos.
// Funciona en el plan gratuito (Spark): solo hace lecturas, una por documento.
//
// El archivo queda en respaldos/ (fuera de git: tiene tus datos personales).
// Guardá una copia en otro lado (Drive, un pendrive).
//
// A diferencia del Excel, el JSON guarda TODO tal cual está en la base
// (colores, subcategorías, archivados…): es el formato para restaurar.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, getFirestore, terminate, Timestamp } from 'firebase/firestore'
import { resumirRespaldo } from './resumen-respaldo.mjs'

// periodos: las fechas de cierre y vencimiento de las tarjetas (desde el PR #13).
// fijos: los gastos e ingresos fijos.
const COLECCIONES = ['movimientos', 'categorias', 'mediosPago', 'periodos', 'fijos']

// Lee el .env del proyecto (las mismas claves que usa la app).
async function leerEnv() {
  let texto
  try {
    texto = await readFile(new URL('../.env', import.meta.url), 'utf8')
  } catch {
    throw new Error('No encontré el archivo .env (copialo de .env.example y completalo).')
  }
  const env = {}
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

// Pregunta por la terminal. Con `oculto`, no muestra lo que se escribe.
function preguntar(texto, { oculto = false } = {}) {
  return new Promise((resolver) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (oculto) {
      rl._writeToOutput = (s) => {
        if (s.includes(texto)) rl.output.write(s)
      }
    }
    rl.question(texto, (respuesta) => {
      rl.close()
      if (oculto) process.stdout.write('\n')
      resolver(respuesta.trim())
    })
  })
}

// Timestamps de Firestore → texto ISO, para que el JSON se pueda leer.
function aJson(valor) {
  if (valor instanceof Timestamp) return { _fecha: valor.toDate().toISOString() }
  if (Array.isArray(valor)) return valor.map(aJson)
  if (valor && typeof valor === 'object')
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aJson(v)]))
  return valor
}

async function main() {
  const env = await leerEnv()
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  })

  const email = process.env.RESPALDO_EMAIL || (await preguntar('Email: '))
  const clave = await preguntar('Contraseña: ', { oculto: true })

  const auth = getAuth(app)
  const { user } = await signInWithEmailAndPassword(auth, email, clave)
  const db = getFirestore(app)

  const respaldo = {
    version: 1,
    creado: new Date().toISOString(),
    proyecto: env.VITE_FIREBASE_PROJECT_ID,
    usuario: { uid: user.uid, email: user.email },
    perfil: aJson((await getDoc(doc(db, 'users', user.uid))).data() ?? null),
  }
  for (const nombre of COLECCIONES) {
    const snap = await getDocs(collection(db, 'users', user.uid, nombre))
    respaldo[nombre] = snap.docs.map((d) => ({ id: d.id, ...aJson(d.data()) }))
  }

  const ahora = new Date()
  const sello = ahora.toISOString().slice(0, 16).replace('T', '-').replace(':', '')
  const carpeta = new URL('../respaldos/', import.meta.url)
  await mkdir(carpeta, { recursive: true })
  const archivo = new URL(`respaldo-${sello}.json`, carpeta)
  await writeFile(archivo, JSON.stringify(respaldo, null, 2))
  console.log(`\nListo: respaldos/respaldo-${sello}.json\n`)
  console.log(resumirRespaldo(respaldo).join('\n'))

  await signOut(auth)
  await terminate(db)
}

main().catch((e) => {
  const mensajes = {
    'auth/invalid-credential': 'Email o contraseña incorrectos.',
    'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
    'auth/network-request-failed': 'Sin conexión.',
  }
  console.error(`\nNo se pudo hacer el respaldo: ${mensajes[e.code] ?? e.message}`)
  process.exit(1)
})
