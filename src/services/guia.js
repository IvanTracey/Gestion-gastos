// La guía para usuarios nuevos: textos y pasos. Funciones y datos puros (sin
// Firebase ni React). Se usa en la bienvenida, en "Poné la app al día" (Inicio), al
// cargar un movimiento y en Ajustes → Cómo usar la app: los textos se cambian acá
// una sola vez.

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

// Fijos para elegir de un toque, según las categorías que tiene el usuario (la
// clave es el id de la categoría sugerida). `aproximado`: cambia cada vez.
const fijo = (nombre, extra = {}) => ({ nombre, aproximado: false, frecuencia: 'mensual', ...extra })
export const FIJOS_SUGERIDOS = {
  'i-sueldo': [fijo('Sueldo')],
  'g-casa': [
    fijo('Alquiler'),
    fijo('Expensas', { aproximado: true }),
    fijo('Impuestos', { aproximado: true, frecuencia: 'bimestral' }),
  ],
  'g-servicios': [
    fijo('Agua', { aproximado: true }),
    fijo('Luz', { aproximado: true }),
    fijo('Gas', { aproximado: true }),
    fijo('Celular'),
    fijo('Internet'),
    fijo('Suscripción'),
  ],
  'g-auto': [fijo('Seguro'), fijo('Patente', { frecuencia: 'bimestral' })],
  'g-salud': [fijo('Prepaga')],
  'g-deporte': [fijo('Gimnasio')],
  'g-educacion': [fijo('Cuota')],
}

// Los grupos de la pantalla: una categoría con sus sugerencias. `cargado`: ya
// tiene un fijo con ese nombre. Si la sugerencia coincide con una subcategoría
// ("Luz", "Suscripción" → "Suscripciones"), la usa.
export function gruposDeFijos(categorias, fijos) {
  const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
  return Object.entries(FIJOS_SUGERIDOS)
    .map(([id, sugeridos]) => ({ categoria: categorias.find((c) => c.id === id && !c.archivada), sugeridos }))
    .filter((g) => g.categoria)
    .map(({ categoria, sugeridos }) => ({
      categoria,
      sugeridos: sugeridos.map((s) => ({
        ...s,
        subcategoriaId:
          (categoria.subcategorias ?? []).find(
            (x) => !x.archivada && (igual(x.nombre, s.nombre) || igual(x.nombre, `${s.nombre.replace(/ón$/, 'on')}es`)),
          )?.id ?? null,
        cargado: fijos.some((f) => f.categoriaId === categoria.id && igual(f.concepto ?? '', s.nombre)),
      })),
    }))
}
