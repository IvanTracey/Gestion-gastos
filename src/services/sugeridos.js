// Categorías y medio de pago que se crean al entrar por primera vez
// (ver "Categorías sugeridas" en las decisiones del proyecto).
// Cada usuario después puede renombrarlas, archivarlas o agregar nuevas.
//
// Los id son fijos ("g-super", "s-alquiler"...): si la carga se repitiera por
// algún motivo (dos pestañas abiertas a la vez), se escribe sobre el mismo
// documento en vez de duplicarlo.
import { COLORES } from './opciones.js'

const gasto = [
  ['super', 'Supermercado', []],
  ['casa', 'Casa', ['Alquiler', 'Expensas', 'Impuestos', 'Seguro del hogar', 'Mantenimiento']],
  ['servicios', 'Servicios', ['Luz', 'Gas', 'Agua', 'Internet', 'Celular', 'Suscripciones']],
  ['auto', 'Auto', ['Patente', 'Seguro', 'Cochera', 'Arreglos', 'Combustible', 'Peajes', 'Estacionamiento']],
  ['transporte', 'Transporte', ['Transporte público', 'Aplicaciones']],
  ['salud', 'Salud', ['Prepaga', 'Remedios', 'Controles', 'Gastos ajenos']],
  ['hijos', 'Hijos', ['Escolaridad', 'Niñera', 'Actividades']],
  ['deporte', 'Deporte/Educación', ['Gimnasio', 'Fútbol', 'Cursos', 'Inglés']],
  ['ocio', 'Ocio', ['Clases', 'Hobby', 'Cerámica']],
  ['ropa', 'Ropa/Estética', ['Ropa', 'Peluquería']],
  ['salidas', 'Salidas/Juntadas', ['Comer afuera', 'Bar/Boliche', 'Encuentros']],
  ['mascotas', 'Mascotas', ['Veterinario', 'Remedios', 'Comida']],
  ['regalos', 'Regalos', []],
  ['viajes', 'Viajes', []],
  ['tramites', 'Trámites/Impuestos', ['Monotributo', 'Caja profesional', 'Contador']],
  ['prestamos', 'Préstamos', []],
  ['otros', 'Otros', [], true],
]

const ingreso = [
  ['sueldo', 'Sueldo', []],
  ['extras', 'Trabajos extra y ventas', []],
  ['reintegros', 'Reintegros', []],
  ['otros', 'Otros ingresos', [], true],
]

// "Luz" → { id: "s-servicios-luz", nombre: "Luz", archivada: false }
const slug = (texto) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')

function armar(lista, tipo, prefijo) {
  return lista.map(([clave, nombre, subcategorias, protegida = false], i) => ({
    id: `${prefijo}-${clave}`,
    datos: {
      nombre,
      tipo,
      color: COLORES[i % COLORES.length],
      icono: null,
      orden: i,
      archivada: false,
      protegida, // "Otros": se puede renombrar, pero no archivar (red de seguridad)
      usos: 0,
      subcategorias: subcategorias.map((s) => ({ id: `s-${clave}-${slug(s)}`, nombre: s, archivada: false })),
    },
  }))
}

export const CATEGORIAS_SUGERIDAS = [...armar(gasto, 'gasto', 'g'), ...armar(ingreso, 'ingreso', 'i')]

// Ejemplos para agregar una subcategoría propia, donde lo sugerido no alcanza
// (cada viaje o cada hijo es distinto para cada uno).
export const EJEMPLOS_SUBCATEGORIA = {
  'g-viajes': 'Ej.: Finde Carnaval, Córdoba 27',
  'g-regalos': 'Ej.: Cumpleaños',
  'g-prestamos': 'Ej.: Préstamo del banco',
}

// El resto de los medios (cuenta, billeteras, tarjetas) se agregan en el
// primer ingreso o desde el formulario con "+ Nuevo".
export const MEDIOS_SUGERIDOS = [
  {
    id: 'efectivo',
    datos: { nombre: 'Efectivo', tipo: 'efectivo', archivado: false, diaCierre: null, diaVencimiento: null },
  },
]

// "¿Con qué pagás?" (primer ingreso): medios para elegir rápido. El grupo
// define el tipo (lo que importa para el saldo); el nombre se puede cambiar.
// Efectivo ya existe (lo crea inicializarCuenta) y viene marcado.
const medio = (id, nombre, tipo) => ({
  id,
  datos: { nombre, tipo, archivado: false, diaCierre: null, diaVencimiento: null },
})

export const MEDIOS_INICIALES = [
  medio('efectivo', 'Efectivo', 'efectivo'),
  medio('m-dinero-mp', 'Dinero MP', 'cuenta'),
  medio('m-dinero-nx', 'Dinero Naranja X', 'cuenta'),
  medio('m-cuenta-dni', 'Cuenta DNI', 'cuenta'),
  medio('m-cuenta-bancaria', 'Cuenta bancaria', 'cuenta'),
  medio('m-visa-mp', 'Visa MP', 'credito'),
  medio('m-visa-santander', 'Visa Santander', 'credito'),
  medio('m-naranja-x', 'Naranja X', 'credito'),
]
