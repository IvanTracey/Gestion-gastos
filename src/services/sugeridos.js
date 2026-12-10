// Categorías y medio de pago que se crean al entrar por primera vez
// (ver "Categorías sugeridas" en las decisiones del proyecto).
// Cada usuario después puede renombrarlas, archivarlas o agregar nuevas.
//
// Los id son fijos ("g-super", "s-alquiler"...): si la carga se repitiera por
// algún motivo (dos pestañas abiertas a la vez), se escribe sobre el mismo
// documento en vez de duplicarlo.
import { COLORES } from './opciones.js'

const gasto = [
  ['super', 'Supermercado y día a día', []],
  ['casa', 'Casa', ['Alquiler', 'Expensas', 'Mantenimiento']],
  ['servicios', 'Servicios', ['Luz', 'Gas', 'Agua', 'Internet', 'Celular']],
  ['auto', 'Auto', ['Patente', 'Seguro', 'Arreglos', 'Combustible', 'Peajes', 'Estacionamiento']],
  ['transporte', 'Transporte', ['Colectivo', 'Tren', 'Taxi', 'Aplicaciones']],
  ['salud', 'Salud', []],
  ['ropa', 'Ropa y estética', []],
  ['salidas', 'Salidas y juntadas', ['Comer afuera', 'Bares', 'Encuentros']],
  ['deporte', 'Deporte y ocio', ['Gimnasio', 'Club', 'Clases', 'Hobbies']],
  ['gustos', 'Gustos personales', []],
  ['mascotas', 'Mascotas', []],
  ['regalos', 'Regalos', []],
  ['viajes', 'Viajes', []],
  ['educacion', 'Educación y cursos', []],
  ['tramites', 'Trámites e impuestos', []],
  ['suscripciones', 'Suscripciones', []],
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

// El resto de los medios (cuenta, billeteras, tarjetas) se agregan en el
// primer ingreso o desde el formulario con "+ Nuevo".
export const MEDIOS_SUGERIDOS = [
  { id: 'efectivo', datos: { nombre: 'Efectivo', tipo: 'efectivo', archivado: false, diaCierre: null, diaVencimiento: null } },
]
