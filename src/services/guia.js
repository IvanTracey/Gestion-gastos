// La guía para usuarios nuevos: textos y pasos. Funciones y datos puros (sin
// Firebase ni React). Se usa en la bienvenida, en "Primeros pasos" (Inicio), al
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

// "Primeros pasos" (Inicio): cada uno se tilda solo, mirando los datos de la
// cuenta. El de la tarjeta aparece solo si tiene alguna.
// `accion`: { carga } abre el formulario preparado; { ruta } va a esa pantalla.
export function primerosPasos({ perfil, fijos, tarjetas, tarjetasSinFechas }) {
  const pasos = [
    {
      id: 'gasto',
      titulo: 'Cargá tu primer gasto',
      detalle: 'Te mostramos cómo, según qué gasto sea',
      hecho: Boolean(perfil.ultimaCarga?.porTipo?.gasto) || fijos.some((f) => f.tipo === 'gasto'),
      accion: { carga: { tipo: 'gasto', guia: true } },
    },
    {
      id: 'sueldo',
      titulo: 'Agregá tu sueldo o lo que cobrás',
      detalle: 'Así sabés si llegás a fin de mes',
      hecho: fijos.some((f) => f.tipo === 'ingreso'),
      accion: { carga: { tipo: 'ingreso', esFijo: true } },
    },
    {
      id: 'fijos',
      titulo: 'Agregá lo que pagás todos los meses',
      detalle: 'Alquiler, luz, internet: los cargás una sola vez',
      hecho: fijos.some((f) => f.tipo === 'gasto'),
      accion: { carga: { tipo: 'gasto', esFijo: true } },
    },
  ]
  if (tarjetas > 0)
    pasos.push({
      id: 'tarjeta',
      titulo: 'Poné las fechas de tu tarjeta',
      detalle: 'Para que cada compra entre en el resumen que le toca',
      hecho: tarjetasSinFechas === 0,
      accion: { ruta: '/agenda?ver=tarjetas' },
    })
  // Al final: es una foto de hoy, y tiene sentido cuando ya está cargado lo que falta pagar.
  pasos.push({
    id: 'saldo',
    titulo: 'Cargá cuánta plata tenés hoy',
    detalle: 'Lo que ves en tu billetera y en tus cuentas',
    hecho: perfil.cargoSaldo !== false,
    accion: { ruta: '/ajustes/saldo' },
  })
  return pasos
}
