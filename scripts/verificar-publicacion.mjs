// Revisión antes de publicar la app en Firebase Hosting.
//   La corren solos `npm run deploy:app` y `npm run deploy:prueba`.
//
// Publicar es subir la carpeta dist/ (lo que arma `vite build`) a internet. El build
// mete adentro las claves de Firebase que lee del .env (o de las variables del
// entorno, como los secretos de Codespaces). Si faltan, o si apuntan a los
// emuladores, la app publicada no anda en ningún celular. Esta revisión frena la
// publicación antes de que eso pase y explica qué falta.
//
// Con --principal (lo usa deploy:app) además pide estar en main y sin cambios sin
// subir: la versión principal tiene que ser exactamente lo que está en GitHub.

import { execSync } from 'node:child_process'
import { loadEnv } from 'vite'

const principal = process.argv.includes('--principal')
const problemas = []

// loadEnv junta lo mismo que ve `vite build`: el .env y las variables del entorno
// que empiezan con VITE_.
const env = loadEnv('production', process.cwd(), 'VITE_')

const necesarias = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
]
const faltan = necesarias.filter((clave) => !env[clave])
if (faltan.length) {
  problemas.push(
    `Faltan claves de Firebase: ${faltan.join(', ')}.\n` +
      '  En la PC: copiá .env.example como .env y completalo.\n' +
      '  En Codespaces: cargalas como secretos del repo (Settings → Secrets and variables → Codespaces)\n' +
      '  y reiniciá el Codespace.',
  )
}

if (env.VITE_USAR_EMULADORES === 'true') {
  problemas.push(
    'VITE_USAR_EMULADORES está en true: la app publicada buscaría los emuladores en el celular y no\n' +
      '  cargaría nada. Ponelo en false en el .env antes de publicar.',
  )
}

if (principal) {
  const git = (comando) => execSync(`git ${comando}`, { encoding: 'utf8' }).trim()
  const rama = git('rev-parse --abbrev-ref HEAD')
  if (rama !== 'main') {
    problemas.push(
      `Estás en la rama "${rama}". La versión principal se publica desde main:\n` +
        '  git checkout main && git pull\n' +
        '  (para probar una rama, usá npm run deploy:prueba)',
    )
  }
  if (git('status --porcelain')) {
    problemas.push(
      'Hay cambios sin commitear. La versión principal tiene que ser igual a lo que está en GitHub\n' +
        '  (git status muestra cuáles son).',
    )
  }
}

if (problemas.length) {
  console.error('\n✗ No se publica todavía:\n')
  for (const problema of problemas) console.error(`- ${problema}\n`)
  process.exit(1)
}

console.log(`✓ Listo para publicar en el proyecto ${env.VITE_FIREBASE_PROJECT_ID}.`)
