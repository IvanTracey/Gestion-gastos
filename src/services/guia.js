// La guía para usuarios nuevos: textos y pasos. Funciones y datos puros (sin
// Firebase ni React). Se usa en la bienvenida, en "Poné la app al día" (Inicio), al
// cargar un movimiento y en Ajustes → Cómo usar la app: los textos se cambian acá
// una sola vez.
import { normalizar } from './opciones.js'

// Para qué sirve la app (la visión de Ivan). `icono`: ver ParaQueSirve.jsx.
export const PARA_QUE_SIRVE = [
  {
    icono: 'categorias',
    titulo: 'Saber en qué se te va la plata',
    texto: 'Cada gasto va a su categoría, verás cuánto se llevó cada una en el mes.',
  },
  {
    icono: 'agenda',
    titulo: 'No olvidarte de ningún pago',
    texto: 'Agendás lo que tenés que pagar y cobrar. Lo que vence en los próximos 7 días aparece en el Inicio.',
  },
  {
    icono: 'tarjetas',
    titulo: 'Toda la info de tus tarjetas',
    texto: 'Compras, cuotas y resúmenes en un solo lugar, sin entrar a la app de cada banco.',
  },
  {
    icono: 'libre',
    titulo: 'Saber si llegás a fin de mes',
    texto: 'Ves cuánto te queda libre cada mes, después de pagar todo.',
  },
]

// Los cuatro casos al cargar un gasto. `preset`: cómo se prepara el formulario.
// `fecha` es lo que más confunde: por eso va siempre, y aparte.
export const CASOS_DE_GASTO = [
  {
    id: 'pagado',
    titulo: 'Ya lo pagué',
    ejemplo: 'El súper, con efectivo, débito o transferencia',
    fecha: 'El día en que lo pagaste.',
    detalle: 'Lo resta en el momento de tu saldo disponible.',
    preset: { esFijo: false, agendar: false, credito: false },
  },
  {
    id: 'tarjeta',
    titulo: 'Lo compré con tarjeta de crédito',
    ejemplo: 'Unas zapatillas en 3 cuotas',
    fecha: 'El día de la compra, no el día en que vence el resumen.',
    detalle:
      'Cargá el total y elegí en cuántas cuotas. Entra solo en el resumen que le toca, y baja de tu disponible cuando pagás ese resumen.',
    preset: { esFijo: false, agendar: false, credito: true },
  },
  {
    id: 'futuro',
    titulo: 'Lo tengo que pagar más adelante',
    ejemplo: 'La patente o el service del auto: una sola vez',
    fecha: 'El día en que vence.',
    detalle: 'Queda en la Agenda. Cuando lo pagues, lo marcás como pagado y recién ahí baja de tu disponible.',
    preset: { esFijo: false, agendar: true, credito: false },
  },
  {
    id: 'fijo',
    titulo: 'Se repite',
    ejemplo: 'El alquiler, la luz, el gimnasio, Netflix',
    fecha: 'El día en que vence el próximo. Las que siguen se calculan solas.',
    detalle:
      'Lo cargás una sola vez y aparece solo cada vez que vence. Si lo pagás con tarjeta, elegila: se carga solo en el resumen.',
    preset: { esFijo: true, agendar: false, credito: false },
  },
]

export const CONSEJOS = [
  'Cargá los gastos en el momento: son unos segundos y no te olvidás de ninguno.',
  'Agendá también lo que todavía no pagaste. Así “Te queda libre” te dice la verdad.',
  'Elegí bien la categoría: de eso depende saber en qué se te va la plata.',
  'Cuando te llegue el resumen de la tarjeta, confirmalo en la app. Así un error no pasa al mes siguiente.',
  'Si el disponible no coincide con lo que tenés, corregilo en Ajustes → Ajustar saldo.',
]

// "Poné la app al día" (Inicio): lo que una cuenta nueva carga al empezar para que
// los números sirvan desde el primer día. Lo ya pagado no hace falta; lo que
// todavía se debe, sí. La app no puede saber si alguien ya cargó TODAS sus
// cuotas o sus fijos: eso lo dice el usuario con "Listo" (`pasosListos`).
export function pasosParaArrancar({ perfil, tarjetas }) {
  const listos = perfil.pasosListos ?? []
  const pasos = [
    {
      id: 'fijos',
      titulo: 'Lo que se repite',
      detalle: 'Alquiler, luz, internet, tu sueldo: los cargás una sola vez',
      ruta: '/empezar/fijos',
      hecho: listos.includes('fijos'),
    },
    {
      id: 'saldo',
      titulo: 'Cuánta plata tenés hoy',
      detalle: 'Lo que ves en tu billetera y en tus cuentas',
      ruta: '/ajustes/saldo',
      hecho: perfil.cargoSaldo !== false,
    },
  ]
  if (tarjetas > 0)
    pasos.unshift({
      id: 'tarjetas',
      titulo: tarjetas === 1 ? 'Tu tarjeta' : 'Tus tarjetas',
      detalle: 'Las fechas, las cuotas que te faltan y las compras de este resumen',
      ruta: '/empezar/tarjetas',
      hecho: listos.includes('tarjetas'),
    })
  return pasos
}

// "Lo que se repite": se ofrecen TODAS las subcategorías que tiene el usuario (por
// eso conviene elegirlas bien al principio). Una categoría sin subcategorías se
// ofrece ella misma ("Sueldo", "Supermercado").
// Estas suelen cambiar de monto cada vez: arrancan como "aproximado".
const CAMBIAN = new Set(
  [
    ...['Expensas', 'Impuestos', 'Mantenimiento', 'Luz', 'Gas', 'Agua', 'Arreglos', 'Combustible', 'Peajes'],
    ...['Estacionamiento', 'Transporte público', 'Aplicaciones', 'Remedios', 'Controles', 'Gastos ajenos'],
    ...['Veterinario', 'Comida', 'Hobby', 'Ropa', 'Comer afuera', 'Bar/Boliche', 'Encuentros', 'Supermercado'],
    ...['Regalos', 'Trabajos extra y ventas', 'Reintegros'],
  ].map(normalizar),
)
const BIMESTRALES = new Set(['Impuestos', 'Patente'].map(normalizar))

// Estas no suelen ser fijas: van detrás de "Ver más" (idea de Ivan). Se pueden
// cargar igual: hay quien tiene todos los meses el mismo gasto de súper.
const POCO_FIJAS = new Set(
  [
    ...['Supermercado', 'Regalos', 'Trabajos extra y ventas', 'Reintegros', 'Mantenimiento', 'Arreglos'],
    ...['Combustible', 'Peajes', 'Estacionamiento', 'Transporte público', 'Aplicaciones', 'Controles'],
    ...['Gastos ajenos', 'Veterinario', 'Hobby'],
  ].map(normalizar),
)
// En estas categorías, todo (también las subcategorías que agregue el usuario).
const CATEGORIAS_POCO_FIJAS = new Set(['g-super', 'g-regalos', 'g-viajes', 'g-ropa', 'g-salidas'])

// Los grupos de la pantalla, en dos listas: { principales, resto }. Una categoría
// puede estar en las dos ("Auto": Seguro arriba, Peajes en el resto).
// `otro`: si lleva "+ Otro" (una sola vez por categoría).
export function seccionesDeFijos(categorias, fijos) {
  const principales = []
  const resto = []
  for (const { categoria, opciones } of gruposDeFijos(categorias, fijos)) {
    const todas = CATEGORIAS_POCO_FIJAS.has(categoria.id)
    const poco = opciones.filter((o) => todas || POCO_FIJAS.has(normalizar(o.nombre)))
    const fijas = opciones.filter((o) => !poco.includes(o))
    if (fijas.length > 0) principales.push({ categoria, opciones: fijas, otro: true })
    if (poco.length > 0) resto.push({ categoria, opciones: poco, otro: fijas.length === 0 })
  }
  return { principales, resto }
}

// Cada categoría con sus opciones.
// → [{ categoria, opciones: [{ nombre, subcategoriaId, aproximado, frecuencia, fijo }] }]
// `fijo`: el ya cargado con ese nombre, o null. Los cargados con otro nombre
// ("Netflix", de Suscripciones) van al final como una opción más, y la
// subcategoría sigue disponible para cargar otro.
export function gruposDeFijos(categorias, fijos) {
  const conOpciones = categorias
    .filter((c) => !c.archivada && !c.protegida)
    .map((categoria) => {
      const propios = fijos.filter((f) => f.categoriaId === categoria.id)
      const subs = (categoria.subcategorias ?? []).filter((s) => !s.archivada)
      const base = subs.length > 0 ? subs : [{ id: null, nombre: categoria.nombre }]
      const opciones = base.map(({ id, nombre }) => {
        const clave = normalizar(nombre)
        return {
          nombre,
          subcategoriaId: id,
          aproximado: CAMBIAN.has(clave),
          frecuencia: BIMESTRALES.has(clave) ? 'bimestral' : 'mensual',
          fijo: propios.find((f) => normalizar(f.concepto ?? '') === clave) ?? null,
        }
      })
      const mostrados = new Set(opciones.map((o) => o.fijo?.id))
      const otros = propios
        .filter((f) => !mostrados.has(f.id))
        .map((f) => ({ nombre: f.concepto || categoria.nombre, subcategoriaId: f.subcategoriaId ?? null, fijo: f }))
      return { categoria, conSubs: subs.length > 0, opciones: [...opciones, ...otros] }
    })
  // Primero los ingresos (el sueldo), después lo que tiene subcategorías.
  const lugar = (g) => (g.categoria.tipo === 'ingreso' ? 0 : g.conSubs ? 1 : 2)
  return conOpciones.sort((a, b) => lugar(a) - lugar(b))
}
