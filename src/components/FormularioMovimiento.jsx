import { useEffect, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import {
  crearCategoria,
  crearFijo,
  crearMedioPago,
  actualizarMovimiento,
  crearMovimiento,
  crearSubcategoria,
  escucharMovimientos,
  escucharPendientes,
  guardarCompraEnCuotas,
  movimientosDeCompra,
  MONEDAS,
  SIN_CONEXION_CUOTAS,
  reactivarCategoria,
  reactivarMedioPago,
  reactivarSubcategoria,
} from '../services/gastosService.js'
import {
  fechaCorta,
  fechaAInput,
  fechaDesdeInput,
  formatearEntradaMonto,
  formatearMoneda,
  montoATexto,
  opcionDeFecha,
  parsearMonto,
  resolverFecha,
} from '../services/formato.js'
import { rangoDelPeriodo, resumenEnUso, resumenVencidoDeCompra } from '../services/tarjetas.js'
import { armarCuotas, cuotasVencidas, OPCIONES_CUOTAS, validarCuotas, valoresDeCuotas } from '../services/cuotas.js'
import {
  agendadoParecido,
  cargoParecido,
  fijoParecido,
  FRECUENCIAS,
  montosDesde,
  textoFrecuencia,
} from '../services/fijos.js'
import { useFijos } from '../hooks/useFijos.js'
import { IconFijo } from './Icons.jsx'
import {
  buscarPorNombre,
  colorSiguiente,
  mediosDisponibles,
  opcionesVisibles,
  ordenarCategorias,
} from '../services/opciones.js'
import { anteriorAlSaldo } from '../services/calculos.js'
import { describir, textosFecha } from '../services/presentacion.js'
import CrearMedioPago from './CrearMedioPago.jsx'
import CrearOpcion from './CrearOpcion.jsx'
import GuiaCarga from './GuiaCarga.jsx'
import ElegirFecha from './ElegirFecha.jsx'
import PreguntaSaldo from './PreguntaSaldo.jsx'
import { Bloque, Chip, Interruptor, Segmentado } from './Opciones.jsx'

// Cuántas categorías se ven antes de tocar "Más".
const CATEGORIAS_A_LA_VISTA = 7

// Categoría y medio de pago a precargar para un tipo (gasto o ingreso):
// los últimos usados, si siguen activos.
function preferidos(perfil, categorias, medios, tipo) {
  const ultimos = perfil.ultimaCarga?.porTipo?.[tipo] ?? {}
  const cats = ordenarCategorias(categorias, tipo)
  const meds = mediosDisponibles(medios, tipo)
  return {
    categoriaId: cats.some((c) => c.id === ultimos.categoriaId) ? ultimos.categoriaId : null,
    medioPagoId: meds.some((m) => m.id === ultimos.medioPagoId) ? ultimos.medioPagoId : (meds[0]?.id ?? null),
  }
}

// El medio que corresponde a un caso de la guía: una tarjeta o algo que no lo sea.
// Si el que está elegido ya sirve, queda.
function medioParaCaso(medios, elegidoId, credito) {
  const sirve = (m) => !m.archivado && (m.tipo === 'credito') === credito
  const elegido = medios.find((m) => m.id === elegidoId)
  return elegido && sirve(elegido) ? elegidoId : (medios.find(sirve)?.id ?? null)
}

// Valores iniciales para editar un movimiento existente.
// Una cuota (PR #20) se edita como la compra entera: el total, la fecha de la
// compra y en cuántas cuotas.
function valoresDe(mov) {
  return {
    tipo: mov.tipo,
    moneda: mov.moneda,
    montoTexto: montoATexto(mov.compra ? mov.compra.total : mov.monto),
    cuotas: mov.compra?.cuotas ?? 1,
    pagadasAntes: mov.compra?.pagadasAntes ?? 0,
    categoriaId: mov.categoriaId,
    subcategoriaId: mov.subcategoriaId ?? null,
    concepto: mov.concepto ?? '',
    medioPagoId: mov.medioPagoId,
    agendar: mov.estado === 'pendiente',
    fechaVto: mov.fechaVto ? fechaAInput(mov.fechaVto) : '',
    ...opcionDeFecha(mov.compra ? mov.compra.fecha : mov.fecha),
  }
}

// Formulario de carga rápida de gastos e ingresos. Sirve también para editar:
// con `original` (un movimiento existente) arranca precargado con sus datos.
// Se monta cada vez que se abre el panel, así arranca limpio con los últimos
// valores usados. `onGuardado` recibe { id, tipo, estado, categoriaId, listo, editado }.
// `preset`: cómo arranca uno nuevo ({ tipo, esFijo, agendar, credito, medioPagoId,
// enCuotas, guia }). `guia` muestra primero "¿Cómo es ese gasto?". `enCuotas`: una
// compra vieja con cuotas por pagar (al poner la app al día).
export default function FormularioMovimiento({ onGuardado, original = null, preset = {} }) {
  const { uid, categorias, mediosPago, periodos, perfil, fijos } = useDatos()

  // Valores iniciales: se calculan una sola vez, al abrir el panel.
  const [inicial] = useState(() => {
    if (original) return valoresDe(original)
    const tipo = preset.tipo ?? (perfil.ultimaCarga?.tipo === 'ingreso' ? 'ingreso' : 'gasto')
    const moneda = MONEDAS.includes(perfil.ultimaCarga?.moneda) ? perfil.ultimaCarga.moneda : 'ARS'
    const valores = {
      tipo,
      moneda,
      agendar: Boolean(preset.agendar),
      ...preferidos(perfil, categorias, mediosPago, tipo),
    }
    if (preset.credito !== undefined)
      valores.medioPagoId = medioParaCaso(mediosPago, preset.medioPagoId ?? valores.medioPagoId, preset.credito)
    if (preset.enCuotas) Object.assign(valores, { cuando: 'otra', fechaOtra: '' })
    return valores
  })

  const [tipo, setTipo] = useState(inicial.tipo)
  const [montoTexto, setMontoTexto] = useState(inicial.montoTexto ?? '')
  const [moneda, setMoneda] = useState(inicial.moneda)
  const [categoriaId, setCategoriaId] = useState(inicial.categoriaId)
  const [subcategoriaId, setSubcategoriaId] = useState(inicial.subcategoriaId ?? null)
  const [concepto, setConcepto] = useState(inicial.concepto ?? '')
  const [medioPagoId, setMedioPagoId] = useState(inicial.medioPagoId)
  // "Lo pago/cobro más adelante": se agenda como pendiente, sin medio de pago
  // (se elige al marcarlo como pagado, en la Agenda).
  const [agendar, setAgendar] = useState(inicial.agendar ?? false)
  const [fechaVto, setFechaVto] = useState(inicial.fechaVto ?? '')
  const [cuando, setCuando] = useState(inicial.cuando ?? 'hoy') // 'hoy' | 'ayer' | 'otra'
  // "Hoy" en formato de calendario, calculado una vez al abrir el panel.
  const [hoyTexto] = useState(() => fechaAInput(new Date()))
  const [fechaOtra, setFechaOtra] = useState(inicial.fechaOtra ?? hoyTexto)
  // Compra con tarjeta de un resumen que ya venció: "Ese resumen ya lo pagué".
  // Si el usuario no lo tocó, arranca según el resumen (ver más abajo).
  const [yaPagadaElegida, setYaPagadaElegida] = useState(original ? Boolean(original.yaPagada) : null)
  const [resumenUsado, setResumenUsado] = useState(false)
  // De antes de cargar el saldo: "¿Ya estaba descontado?" (lo normal es que sí).
  const [yaEnSaldo, setYaEnSaldo] = useState(true)
  // Cuotas (PR #20), solo para gastos con tarjeta de crédito.
  const [cuotas, setCuotas] = useState(inicial.cuotas ?? 1)
  const [cuotasOtra, setCuotasOtra] = useState(
    preset.enCuotas ? '' : OPCIONES_CUOTAS.includes(inicial.cuotas ?? 1) ? null : String(inicial.cuotas), // null: eligió una de las comunes
  )
  // null (al poner la app al día): lo que surja de las fechas, hasta que se toque.
  const [yaPagueElegido, setYaPague] = useState(preset.enCuotas ? null : (inicial.pagadasAntes ?? 0) > 0)
  const [pagadasElegidas, setPagadasTexto] = useState(
    preset.enCuotas ? null : inicial.pagadasAntes ? String(inicial.pagadasAntes) : '',
  )
  // Gasto o ingreso fijo: se guarda una ficha y aparece solo en la Agenda cada
  // vez que vence (ver fijos.js). Solo al cargar algo nuevo.
  const [esFijo, setEsFijo] = useState(Boolean(preset.esFijo))
  const [verGuia, setVerGuia] = useState(Boolean(preset.guia))
  const [frecuencia, setFrecuencia] = useState('mensual')
  // Desde cuándo: todo fijo arranca en esta fecha. Desde la guía arranca vacía: con
  // "hoy" puesto, alguien nuevo podía guardar un sueldo como ya cobrado sin querer.
  const [primerVto, setPrimerVto] = useState(preset.esFijo ? '' : hoyTexto)
  const [aproximado, setAproximado] = useState(false)
  const [yaPagoFijoElegido, setYaPagoFijoElegido] = useState(null) // null: según la fecha
  const [reemplazar, setReemplazar] = useState(null) // lo agendado igual: ¿es este? null = sin responder
  const [pendientesAgenda, setPendientesAgenda] = useState([])
  // "¿Es el pago de Luz?": el id del vencimiento si dijo que sí, `no-{id}` si dijo que no.
  const [respuestaFijo, setRespuestaFijo] = useState(null)
  const [cambioMonto, setCambioMonto] = useState(null) // ¿actualizo el monto del fijo desde ahora?
  // Fijo con tarjeta: la tarjeta en la que se carga solo (null = "Otro (lo elijo al pagar)").
  const [tarjetaFijoId, setTarjetaFijoId] = useState(null)
  const [hoyForm] = useState(() => new Date())
  const [inicioDeHoy] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)))
  const { pendientes: fijosPendientes } = useFijos(hoyForm, { activo: !original })

  // Qué se está creando en línea: null | 'categoria' | 'subcategoria' | 'medio'
  const [creando, setCreando] = useState(null)
  const [verTodas, setVerTodas] = useState(false)
  const [notas, setNotas] = useState({}) // avisos chicos por bloque
  const [error, setError] = useState('')

  // Si el movimiento que se edita usa una categoría o un medio archivado, se
  // muestra igual (al final y marcado), para que se vea qué tiene elegido.
  const categoriaArchivada = categorias.find((c) => c.id === categoriaId && c.archivada && c.tipo === tipo)
  const ordenadas = [...ordenarCategorias(categorias, tipo), ...(categoriaArchivada ? [categoriaArchivada] : [])]
  const visibles = verTodas ? ordenadas : opcionesVisibles(ordenadas, categoriaId, CATEGORIAS_A_LA_VISTA)
  const hayMas = ordenadas.length > CATEGORIAS_A_LA_VISTA
  const categoria = categorias.find((c) => c.id === categoriaId)
  const subcategorias = (categoria?.subcategorias ?? []).filter((s) => !s.archivada)
  const medioArchivado = mediosPago.find((m) => m.id === medioPagoId && m.archivado)
  const medios = [...mediosDisponibles(mediosPago, tipo), ...(medioArchivado ? [medioArchivado] : [])]
  // El primer pago de un fijo no ofrece tarjetas de crédito: la tarjeta se elige
  // en "¿Cómo lo pagás?". Si estuviera en los dos lados, elegirla acá dejaría el
  // fijo sin atar a la tarjeta y el próximo cargo no entraría en su resumen.
  const sinCredito = esFijo && tipo === 'gasto'
  const mediosVisibles = sinCredito ? medios.filter((m) => m.tipo !== 'credito') : medios
  const medioElegido = (sinCredito ? mediosVisibles : mediosPago).find((m) => m.id === medioPagoId)
  const esPendiente = agendar
  const fechaTextos = textosFecha(tipo, medioElegido)
  // En cuotas: solo un gasto ya hecho con tarjeta de crédito.
  const puedeCuotas = tipo === 'gasto' && !esPendiente && !esFijo && medioElegido?.tipo === 'credito'
  const cuotasElegidas = !puedeCuotas ? 1 : cuotasOtra === null ? cuotas : Number(cuotasOtra)
  const categoriasPorId = Object.fromEntries(categorias.map((c) => [c.id, c]))

  // ----- Fijos -----
  const fechaPrimerVto = primerVto ? fechaDesdeInput(primerVto) : null
  const primerYaPaso = Boolean(primerVto) && primerVto <= hoyTexto
  // Si el primero es hoy, lo más probable es que se esté cargando porque se pagó.
  // Con tarjeta no se pregunta si ya se pagó: el cargo se registra solo.
  const tarjetasCredito = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)
  const tarjetaFijo = esFijo && tipo === 'gasto' ? (tarjetasCredito.find((m) => m.id === tarjetaFijoId) ?? null) : null
  const yaPagoFijo = esFijo && !tarjetaFijo && primerYaPaso && (yaPagoFijoElegido ?? primerVto === hoyTexto)
  // Al crear un fijo: ¿ya había algo agendado a mano igual, en el mismo mes?
  useEffect(() => {
    if (!esFijo || !uid) return
    return escucharPendientes(uid, setPendientesAgenda, () => setPendientesAgenda([]))
  }, [esFijo, uid])
  const agendadoIgual = esFijo
    ? agendadoParecido(pendientesAgenda, { tipo, categoriaId, subcategoriaId }, fechaPrimerVto)
    : null
  // Al cargar algo con "+": ¿es el pago de un fijo que todavía no se pagó?
  const pagoDeFijo =
    !original && !esFijo && !agendar && cuotasElegidas === 1
      ? fijoParecido(fijosPendientes, { tipo, categoriaId, subcategoriaId }, hoyForm)
      : null
  const vinculado = Boolean(pagoDeFijo) && respuestaFijo === pagoDeFijo.id
  const montoNum = parsearMonto(montoTexto)
  const montoCambiado = vinculado && !pagoDeFijo.fijo.aproximado && montoNum > 0 && montoNum !== pagoDeFijo.monto
  // Al editar el pago (o cargo) de un fijo: si cambia el monto, ¿se actualiza desde ahora?
  const fichaDelOriginal = original?.fijo ? (fijos.find((f) => f.id === original.fijo.id) ?? null) : null
  const montoEditado = Boolean(fichaDelOriginal) && montoNum > 0 && montoNum !== original.monto
  const preguntarActualizo = montoCambiado || (montoEditado && !fichaDelOriginal.aproximado)
  // Al cargar con "+" una compra con tarjeta: ¿es un fijo que ya se carga solo en esa tarjeta?
  const cargoIgual =
    !original && !esFijo && medioElegido?.tipo === 'credito'
      ? cargoParecido(fijos, { medioPagoId: medioElegido.id, categoriaId, subcategoriaId }, hoyForm)
      : null

  // Fecha de la compra, si ya es válida (para las fechas de las cuotas y la sugerencia).
  const fechaCompra = (() => {
    try {
      return resolverFecha(cuando, fechaOtra)
    } catch {
      return null
    }
  })()
  // Cuántas cuotas caen en resúmenes ya vencidos: se sugiere como "ya pagadas".
  const cuotasOk = Number.isInteger(cuotasElegidas) && cuotasElegidas >= 2 && cuotasElegidas <= 60
  const sugeridas =
    puedeCuotas && cuotasOk && fechaCompra
      ? Math.min(
          cuotasVencidas(medioElegido, periodos, { cuotas: cuotasElegidas, fecha: fechaCompra }),
          cuotasElegidas - 1,
        )
      : 0
  // "Ya pagué algunas cuotas" solo tiene sentido si alguna cuota cae en un
  // resumen que ya venció (o si se edita una compra que ya lo tenía).
  const yaPague = yaPagueElegido ?? sugeridas > 0
  const pagadasTexto = pagadasElegidas ?? (sugeridas > 0 ? String(sugeridas) : '')
  const mostrarYaPague = sugeridas > 0 || (inicial.pagadasAntes ?? 0) > 0
  const pagadasAntes = puedeCuotas && cuotasElegidas > 1 && mostrarYaPague && yaPague ? Number(pagadasTexto || 0) : 0
  const resumenVencido = (() => {
    // En cuotas, lo ya pagado se indica con "Ya pagué algunas cuotas".
    if (tipo !== 'gasto' || esPendiente || esFijo || medioElegido?.tipo !== 'credito' || cuotasElegidas > 1) return null
    try {
      return resumenVencidoDeCompra(medioElegido, periodos, resolverFecha(cuando, fechaOtra))
    } catch {
      return null // fecha incompleta o inválida: todavía no se sabe
    }
  })()

  // Si ese resumen vencido ya tiene compras sin marcar como pagadas, se está
  // usando en la app (por ejemplo, falta pagarlo): la compra se suma a lo que
  // falta. Si no, es carga de datos viejos y se da por pagada. Se lee solo
  // cuando hace falta (una compra con tarjeta de un resumen vencido).
  const claveVencido = resumenVencido?.clave ?? null
  const desdeVencido = resumenVencido ? rangoDelPeriodo(resumenVencido).desde.getTime() : null
  const hastaVencido = resumenVencido ? rangoDelPeriodo(resumenVencido).hasta.getTime() : null
  const idOriginal = original?.id ?? null
  useEffect(() => {
    if (!claveVencido || !uid || !medioPagoId) return
    return escucharMovimientos(
      uid,
      { desde: new Date(desdeVencido), hasta: new Date(hastaVencido) },
      (movs) => setResumenUsado(resumenEnUso(movs, medioPagoId, idOriginal)),
      () => setResumenUsado(false),
    )
  }, [uid, claveVencido, desdeVencido, hastaVencido, medioPagoId, idOriginal])
  const yaPagada = yaPagadaElegida ?? !resumenUsado

  // Al editar, se vuelve a preguntar solo si ya se había contestado que sí: si
  // no, ese movimiento ya estaba cargado cuando se calculó el saldo.
  const saldoPrevio =
    !esPendiente && (!original || original.yaEnSaldo)
      ? esFijo
        ? yaPagoFijo && anteriorAlSaldo(perfil.saldoDesde, moneda, fechaPrimerVto, medioElegido)
        : anteriorAlSaldo(perfil.saldoDesde, moneda, fechaCompra, medioElegido)
      : null
  const preguntaSaldo = (
    <PreguntaSaldo desde={saldoPrevio} valor={yaEnSaldo} onCambiar={setYaEnSaldo} esIngreso={tipo === 'ingreso'} />
  )

  const avisar = (bloque, texto) => setNotas((n) => ({ ...n, [bloque]: texto }))
  // Si el servidor rechaza una creación, lo mostramos abajo del formulario.
  const siFalla = (promesa) => promesa.catch((e) => setError(`No se pudo guardar: ${e.message}`))

  // ----- Cambiar entre Gasto e Ingreso -----
  function cambiarTipo(nuevo) {
    if (nuevo === tipo) return
    const p = preferidos(perfil, categorias, mediosPago, nuevo)
    setTipo(nuevo)
    setCategoriaId(p.categoriaId)
    setSubcategoriaId(null)
    setMedioPagoId(p.medioPagoId)
    setCreando(null)
    setNotas({})
  }

  // De la guía: prepara el formulario para ese caso, sin perder lo ya escrito.
  function aplicarCaso(caso) {
    cambiarTipo('gasto')
    setEsFijo(caso.esFijo)
    if (caso.esFijo) setPrimerVto('')
    setAgendar(caso.agendar)
    setMedioPagoId((id) => medioParaCaso(mediosPago, id, caso.credito))
    // Sin tarjetas todavía: se abre directamente para crear una.
    if (caso.credito && !mediosPago.some((m) => m.tipo === 'credito' && !m.archivado)) setCreando('medio')
    setVerGuia(false)
  }

  function elegirCategoria(id) {
    setCategoriaId(id)
    setSubcategoriaId(null)
    if (creando === 'subcategoria') setCreando(null)
  }

  // ----- Crear opciones sin salir del formulario -----
  // Si ya existe una con el mismo nombre, la elegimos en vez de duplicarla
  // (y si estaba archivada, la reactivamos: así no se pierde su historial).

  function nuevaCategoria(nombre) {
    const existente = buscarPorNombre(categorias, nombre, (c) => c.tipo === tipo)
    if (existente) {
      if (existente.archivada) siFalla(reactivarCategoria(uid, existente.id))
      avisar(
        'categoria',
        existente.archivada
          ? `"${existente.nombre}" estaba archivada: la volvimos a activar.`
          : `Ya tenías "${existente.nombre}": la elegimos.`,
      )
      elegirCategoria(existente.id)
    } else {
      const orden = Math.max(0, ...categorias.map((c) => c.orden ?? 0)) + 1
      const { id, listo } = crearCategoria(uid, { nombre, tipo, color: colorSiguiente(categorias), orden })
      siFalla(listo)
      avisar('categoria', '')
      elegirCategoria(id)
    }
    setCreando(null)
  }

  function nuevaSubcategoria(nombre) {
    const existente = buscarPorNombre(categoria.subcategorias ?? [], nombre)
    if (existente) {
      if (existente.archivada) siFalla(reactivarSubcategoria(uid, categoria, existente.id))
      avisar('subcategoria', `Ya tenías "${existente.nombre}": la elegimos.`)
      setSubcategoriaId(existente.id)
    } else {
      const { id, listo } = crearSubcategoria(uid, categoria.id, nombre)
      siFalla(listo)
      avisar('subcategoria', '')
      setSubcategoriaId(id)
    }
    setCreando(null)
  }

  // Una tarjeta creada mientras se carga un fijo es la tarjeta de ese fijo.
  function elegirMedio(id, tipoMedio) {
    if (esFijo && tipoMedio === 'credito') setTarjetaFijoId(id)
    else setMedioPagoId(id)
  }

  function nuevoMedio(datos) {
    // Mismo nombre y mismo tipo = el mismo medio. Con distinto tipo son dos
    // medios distintos (ej.: Mercado Pago billetera y Mercado Pago crédito).
    const existente = buscarPorNombre(mediosPago, datos.nombre, (m) => m.tipo === datos.tipo)
    if (existente) {
      if (existente.archivado) siFalla(reactivarMedioPago(uid, existente.id))
      avisar('medio', `Ya tenías "${existente.nombre}": lo elegimos.`)
      elegirMedio(existente.id, datos.tipo)
    } else {
      const { id, listo } = crearMedioPago(uid, datos)
      siFalla(listo)
      avisar('medio', '')
      elegirMedio(id, datos.tipo)
    }
    setCreando(null)
  }

  // ----- Guardar -----
  // La fecha que se guarda:
  // - Agendado: el día en que se cargó (al marcarlo como pagado pasa a ser la del pago).
  // - Al editar, si no se tocó el día, se conserva la fecha original (con su hora),
  //   así el movimiento no cambia de lugar dentro del día.
  function calcularFecha() {
    if (esPendiente) return original?.fecha ?? new Date()
    const fecha = resolverFecha(cuando, fechaOtra) // valida (no futura, no vacía)
    const fechaOriginal = original?.compra ? original.compra.fecha : original?.fecha
    if (original && fechaAInput(fecha) === fechaAInput(fechaOriginal)) return fechaOriginal
    return fecha
  }

  function guardar(e) {
    e.preventDefault()
    setError('')

    const monto = parsearMonto(montoTexto)
    if (!(monto > 0)) return setError('Ingresá el monto.')
    if (!categoriaId) return setError('Elegí una categoría.')
    if (esFijo) return guardarFijo(monto)
    if (preguntarActualizo && cambioMonto === null)
      return setError('Elegí si actualizo el monto del fijo desde ahora o fue solo esta vez.')
    if (!esPendiente && !medioPagoId) {
      return setError(tipo === 'gasto' ? 'Elegí con qué pagaste.' : 'Elegí dónde entró la plata.')
    }
    if (puedeCuotas && !cuotasOk && cuotasElegidas !== 1) return setError('Indicá en cuántas cuotas, de 2 a 60.')
    if (esPendiente && !fechaVto)
      return setError(tipo === 'gasto' ? 'Indicá cuándo vence.' : 'Indicá cuándo lo cobrás.')
    // Editar una compra en cuotas necesita leer todas sus cuotas del servidor
    // (ver movimientosDeCompra). Sin conexión avisamos acá, sin cerrar el formulario.
    if (original?.compra && !navigator.onLine) return setError(SIN_CONEXION_CUOTAS)

    try {
      const estado = esPendiente ? 'pendiente' : 'pagado'
      const datos = {
        tipo,
        monto,
        moneda,
        fecha: calcularFecha(),
        concepto: concepto.trim(),
        categoriaId,
        subcategoriaId,
        medioPagoId: esPendiente ? null : medioPagoId,
        estado,
        fechaVto: esPendiente ? fechaDesdeInput(fechaVto) : null,
      }
      // Resumen ya vencido: la compra se da por pagada (o deja de estarlo si cambió).
      if (resumenVencido && yaPagada) datos.yaPagada = true
      else if (original?.yaPagada) datos.yaPagada = false
      if (saldoPrevio && yaEnSaldo) datos.yaEnSaldo = true
      else if (original?.yaEnSaldo) datos.yaEnSaldo = false
      const medio = esPendiente ? null : medioElegido
      // En cuotas (o una cuota que se edita): se guarda la compra entera.
      if (cuotasElegidas > 1 || original?.compra) {
        const error = validarCuotas({ cuotas: cuotasElegidas, pagadasAntes })
        if (error) return setError(error)
        const opciones = { medio, cuotas: cuotasElegidas, pagadasAntes }
        if (!original) {
          const { ids, listo } = guardarCompraEnCuotas(uid, datos, opciones)
          onGuardado({ id: ids[0], ids, tipo, estado, categoriaId, listo, cuotas: cuotasElegidas })
          return
        }
        // Al editar: se reemplazan las cuotas viejas (o el movimiento común) por las nuevas.
        const listo = (async () => {
          const viejos = original.compra ? await movimientosDeCompra(uid, original.compra.id) : [original]
          return guardarCompraEnCuotas(uid, datos, { ...opciones, reemplaza: viejos, compraId: original.compra?.id })
            .listo
        })()
        onGuardado({ id: original.id, tipo, estado, categoriaId, listo, editado: true })
        return
      }
      if (original) {
        // El pago de un fijo: en un aproximado, lo último cargado se sugiere la
        // próxima vez; en uno fijo, si se eligió actualizar el monto desde ahora.
        const ficha = fichaDelOriginal
        const montos =
          ficha && montoEditado && (ficha.aproximado || cambioMonto)
            ? montosDesde(ficha, original.fijo.fecha, monto)
            : null
        const listo = actualizarMovimiento(uid, original, datos, {
          medio,
          montosFijo: montos ? { id: ficha.id, montos } : null,
        })
        onGuardado({ id: original.id, tipo, estado, categoriaId, listo, editado: true })
      } else if (vinculado) {
        // El pago (o cobro) de un fijo: cubre ese vencimiento. En un aproximado,
        // la próxima vez se sugiere este monto; en uno fijo, si cambió desde ahora.
        const { fijo, fechaVto } = pagoDeFijo
        datos.fijo = { id: fijo.id, fecha: fechaVto }
        if (!datos.concepto) datos.concepto = fijo.concepto ?? ''
        const montos = fijo.aproximado || cambioMonto ? montosDesde(fijo, fechaVto, monto) : null
        const { id, listo } = crearMovimiento(uid, datos, {
          medio,
          montosFijo: montos ? { id: fijo.id, montos } : null,
        })
        onGuardado({ id, tipo, estado, categoriaId, listo, deFijo: { fijo, montosAntes: montos ? fijo.montos : null } })
      } else {
        const { id, listo } = crearMovimiento(uid, datos, { medio })
        onGuardado({ id, tipo, estado, categoriaId, listo })
      }
    } catch (err) {
      setError(err.message)
    }
  }

  // Guarda un fijo nuevo: la ficha y, si ya se pagó el primero, ese pago.
  function guardarFijo(monto) {
    if (!fechaPrimerVto) return setError(tipo === 'gasto' ? 'Indicá cuándo vence.' : 'Indicá cuándo lo cobrás.')
    if (yaPagoFijo && !medioElegido)
      return setError(tipo === 'gasto' ? 'Elegí con qué lo pagaste.' : 'Elegí dónde entró la plata.')
    if (agendadoIgual && reemplazar === null)
      return setError('Contanos si lo que ya tenías agendado es este mismo fijo.')
    try {
      const reemplaza = agendadoIgual && reemplazar ? agendadoIgual : null
      const { id, movId, listo } = crearFijo(
        uid,
        {
          tipo,
          monto,
          moneda,
          concepto: concepto.trim(),
          categoriaId,
          subcategoriaId,
          aproximado,
          frecuencia,
          desde: fechaPrimerVto,
          medioPagoId: tarjetaFijo?.id ?? null,
        },
        {
          pagado: yaPagoFijo
            ? { medio: medioElegido, fecha: fechaPrimerVto, yaEnSaldo: Boolean(saldoPrevio) && yaEnSaldo }
            : null,
          reemplaza,
        },
      )
      onGuardado({ tipo, listo, fijo: { id, movId, categoriaId, reemplazado: reemplaza } })
    } catch (err) {
      setError(err.message)
    }
  }

  // Los medios de pago (chips + "Nuevo"): en el gasto común y en el primer pago de un fijo.
  const bloqueMedio = (
    <Bloque titulo={tipo === 'gasto' ? 'Medio de pago' : '¿Dónde entró la plata?'} nota={notas.medio}>
      <div className="chips">
        {mediosVisibles.map((m) => (
          <Chip key={m.id} activo={m.id === medioPagoId} onClick={() => setMedioPagoId(m.id)}>
            {m.nombre}
            {m.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
            {m.archivado && <span className="chip-detalle">archivado</span>}
          </Chip>
        ))}
        {creando !== 'medio' && (
          <Chip className="chip-nueva" onClick={() => setCreando('medio')}>
            + Nuevo
          </Chip>
        )}
      </div>
      {sinCredito && tarjetasCredito.length > 0 && creando !== 'medio' && (
        <p className="campo-ayuda">¿Es con tarjeta de crédito? Elegila arriba, en “¿Cómo lo pagás?”.</p>
      )}
      {creando === 'medio' && (
        <CrearMedioPago permitirCredito={tipo === 'gasto'} onCrear={nuevoMedio} onCancelar={() => setCreando(null)} />
      )}
    </Bloque>
  )
  const plata = (n) => formatearMoneda(n, moneda)

  if (verGuia) {
    return (
      <div className="form-carga">
        <p className="texto-suave">¿Cómo es ese gasto? Tocá el que se parezca más.</p>
        <GuiaCarga onElegir={aplicarCaso} />
        <button type="button" className="boton-texto" onClick={() => setVerGuia(false)}>
          Ir directo al formulario
        </button>
      </div>
    )
  }

  return (
    <form className="form-carga" onSubmit={guardar} noValidate>
      <Segmentado
        className="ancho-completo"
        etiqueta="Tipo de movimiento"
        valor={tipo}
        onCambiar={cambiarTipo}
        opciones={[
          { valor: 'gasto', texto: 'Gasto' },
          { valor: 'ingreso', texto: 'Ingreso' },
        ]}
      />

      {/* Siempre a mano al cargar un gasto nuevo, no solo en las cuentas nuevas (pedido de Ivan). */}
      {!original && tipo === 'gasto' && (
        <button type="button" className="boton-texto alinear-izquierda" onClick={() => setVerGuia(true)}>
          ¿No sabés cómo cargarlo? Mirá los casos ›
        </button>
      )}

      {/* Monto: lo primero y lo más grande. inputMode="decimal" abre el teclado numérico. */}
      <div className="fila-monto">
        <span className="monto-simbolo" aria-hidden="true">
          {moneda === 'USD' ? 'US$' : '$'}
        </span>
        <input
          className="monto-input"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={!original}
          placeholder="0"
          aria-label="Monto"
          value={montoTexto}
          onChange={(e) => setMontoTexto(formatearEntradaMonto(e.target.value, montoTexto))}
        />
        <Segmentado
          etiqueta="Moneda"
          valor={moneda}
          onCambiar={setMoneda}
          opciones={MONEDAS.map((m) => ({ valor: m, texto: m }))}
        />
      </div>

      <Bloque titulo="Categoría" nota={notas.categoria}>
        <div className="chips">
          {visibles.map((c) => (
            <Chip key={c.id} color={c.color} activo={c.id === categoriaId} onClick={() => elegirCategoria(c.id)}>
              {c.nombre}
              {c.archivada && <span className="chip-detalle">archivada</span>}
            </Chip>
          ))}
          {hayMas && (
            <Chip className="chip-suave" onClick={() => setVerTodas((v) => !v)}>
              {verTodas ? 'Menos' : 'Más…'}
            </Chip>
          )}
          {(verTodas || !hayMas) && creando !== 'categoria' && (
            <Chip className="chip-nueva" onClick={() => setCreando('categoria')}>
              + Nueva
            </Chip>
          )}
        </div>
        {creando === 'categoria' && (
          <CrearOpcion
            placeholder={tipo === 'gasto' ? 'Nueva categoría de gastos' : 'Nueva categoría de ingresos'}
            onCrear={nuevaCategoria}
            onCancelar={() => setCreando(null)}
          />
        )}
      </Bloque>

      {categoria && (
        <Bloque titulo="Subcategoría (opcional)" nota={notas.subcategoria}>
          <div className="chips">
            {subcategorias.map((s) => (
              <Chip
                key={s.id}
                activo={s.id === subcategoriaId}
                // Tocar la elegida la deselecciona.
                onClick={() => setSubcategoriaId(s.id === subcategoriaId ? null : s.id)}
              >
                {s.nombre}
              </Chip>
            ))}
            {creando !== 'subcategoria' && (
              <Chip className="chip-nueva" onClick={() => setCreando('subcategoria')}>
                + Nueva
              </Chip>
            )}
          </div>
          {creando === 'subcategoria' && (
            <CrearOpcion
              placeholder={`Nueva subcategoría de ${categoria.nombre}`}
              onCrear={nuevaSubcategoria}
              onCancelar={() => setCreando(null)}
            />
          )}
        </Bloque>
      )}

      <label className="campo">
        <span>Concepto (opcional)</span>
        <input
          value={concepto}
          maxLength={80}
          placeholder={tipo === 'gasto' ? 'Ej.: compra semanal' : 'Ej.: sueldo de diciembre'}
          onChange={(e) => setConcepto(e.target.value)}
        />
      </label>

      {/* ¿Es el pago de un fijo que todavía no se pagó? Así no queda dos veces. */}
      {pagoDeFijo && (
        <div className="sugerencia-fijo" role="status">
          <span>
            <IconFijo /> ¿Es {tipo === 'gasto' ? 'el pago' : 'el cobro'} de “
            {describir(pagoDeFijo, categoriasPorId, {}).titulo}” (
            {pagoDeFijo.fechaVto < inicioDeHoy ? 'venció' : 'vence'} el {fechaCorta(pagoDeFijo.fechaVto)},{' '}
            {pagoDeFijo.fijo.aproximado ? '≈ ' : ''}
            {formatearMoneda(pagoDeFijo.monto, pagoDeFijo.moneda)})?
          </span>
          <div className="chips">
            <Chip
              activo={vinculado}
              onClick={() => {
                setRespuestaFijo(pagoDeFijo.id)
                setCambioMonto(null)
                if (!montoTexto) setMontoTexto(montoATexto(pagoDeFijo.monto))
                if (moneda !== pagoDeFijo.moneda) setMoneda(pagoDeFijo.moneda)
              }}
            >
              Sí, es ese
            </Chip>
            <Chip
              activo={respuestaFijo === `no-${pagoDeFijo.id}`}
              onClick={() => setRespuestaFijo(`no-${pagoDeFijo.id}`)}
            >
              No, es otro
            </Chip>
          </div>
          {vinculado && (
            <span className="campo-ayuda">
              Queda {tipo === 'gasto' ? 'pagado' : 'cobrado'} ese vencimiento y sale de la Agenda.
              {pagoDeFijo.fijo.aproximado && ' La próxima vez te sugerimos este monto.'}
            </span>
          )}
          {montoCambiado && (
            <>
              <span>
                ¿Actualizo el monto desde ahora? Antes era {formatearMoneda(pagoDeFijo.monto, pagoDeFijo.moneda)}.
              </span>
              <div className="chips">
                <Chip activo={cambioMonto === true} onClick={() => setCambioMonto(true)}>
                  Sí, desde ahora
                </Chip>
                <Chip activo={cambioMonto === false} onClick={() => setCambioMonto(false)}>
                  No, solo esta vez
                </Chip>
              </div>
            </>
          )}
        </div>
      )}

      {/* Fijo: se carga una vez y aparece solo cada vez que vence. */}
      {!original && (
        <Interruptor
          activo={esFijo}
          onCambiar={(activo) => {
            setEsFijo(activo)
            if (activo) setAgendar(false)
          }}
          texto={tipo === 'gasto' ? '¿Estás creando un gasto fijo?' : '¿Estás creando un ingreso fijo?'}
          detalle={
            esFijo
              ? 'Lo cargás una sola vez: aparece solo en la Agenda cada vez que vence, con el monto sugerido.'
              : tipo === 'gasto'
                ? 'Prendelo si se repite (el alquiler, la luz, el gimnasio).'
                : 'Prendelo si se repite (el sueldo, un alquiler que cobrás).'
          }
        />
      )}

      {esFijo ? (
        <>
          <Bloque titulo="¿Cada cuánto?">
            <div className="chips">
              {FRECUENCIAS.map((f) => (
                <Chip key={f.valor} activo={frecuencia === f.valor} onClick={() => setFrecuencia(f.valor)}>
                  {f.texto}
                </Chip>
              ))}
            </div>
          </Bloque>

          <label className="campo">
            <span>
              {frecuencia === 'semanal'
                ? '¿Cuándo es el próximo?'
                : tipo === 'gasto'
                  ? '¿Cuándo vence el próximo?'
                  : '¿Cuándo lo cobrás?'}
            </span>
            <input type="date" value={primerVto} onChange={(e) => setPrimerVto(e.target.value)} />
            {fechaPrimerVto && (
              <span className="campo-ayuda">
                {textoFrecuencia({ frecuencia, desde: fechaPrimerVto })}, desde el {fechaCorta(fechaPrimerVto)}.
              </span>
            )}
          </label>

          {/* Con tarjeta de crédito importa: se carga solo en el resumen. Efectivo o
              cuenta da igual hasta el momento de pagar. */}
          {tipo === 'gasto' && tarjetasCredito.length > 0 && (
            <Bloque titulo="¿Cómo lo pagás?">
              <div className="chips">
                {tarjetasCredito.map((m) => (
                  <Chip key={m.id} activo={tarjetaFijoId === m.id} onClick={() => setTarjetaFijoId(m.id)}>
                    {m.nombre}
                    <span className="chip-detalle">crédito</span>
                  </Chip>
                ))}
                <Chip activo={!tarjetaFijo} onClick={() => setTarjetaFijoId(null)}>
                  Otro (lo elijo al pagar)
                </Chip>
              </div>
              {tarjetaFijo && fechaPrimerVto && (
                <p className="aviso-info" role="status">
                  Se carga solo en el resumen de la {tarjetaFijo.nombre}:{' '}
                  {textoFrecuencia({ frecuencia, desde: fechaPrimerVto }).toLowerCase()}. Si el monto cambia, lo
                  modificás desde Movimientos.
                  {primerVto <= hoyTexto && ` El del ${fechaCorta(fechaPrimerVto)} se carga apenas lo guardes.`}
                </p>
              )}
            </Bloque>
          )}

          <Interruptor
            activo={aproximado}
            onCambiar={setAproximado}
            texto="El monto es aproximado"
            detalle={
              aproximado
                ? tarjetaFijo
                  ? `Se carga con el último monto (arranca con ${montoNum > 0 ? plata(montoNum) : 'el de arriba'}). Si el resumen dice otro, lo corregís en Movimientos y la próxima vez se usa ese.`
                  : `Cada vez que cargues el ${tipo === 'gasto' ? 'pago' : 'cobro'}, vas a ingresar el valor real. La próxima vez te sugerimos ese importe (arranca con ${montoNum > 0 ? plata(montoNum) : 'el de arriba'}).`
                : 'Prendelo si cambia cada vez (la luz, el gas).'
            }
          />

          {/* Si el primero ya llegó (hoy o antes), puede que ya esté pagado. */}
          {primerYaPaso && !tarjetaFijo && (
            <Interruptor
              activo={yaPagoFijo}
              onCambiar={setYaPagoFijoElegido}
              texto={tipo === 'gasto' ? 'Este ya lo pagué' : 'Este ya lo cobré'}
              detalle={
                yaPagoFijo
                  ? `Se guarda ${tipo === 'gasto' ? 'pagado' : 'cobrado'} el del ${fechaCorta(fechaPrimerVto)}; el próximo aparece en la Agenda.`
                  : `El del ${fechaCorta(fechaPrimerVto)} queda en la Agenda${primerVto < hoyTexto ? (tipo === 'gasto' ? ', vencido' : ', atrasado') : ''}.`
              }
            />
          )}
          {yaPagoFijo && bloqueMedio}
          {preguntaSaldo}

          {/* Lo agendado a mano que parece este mismo fijo: se reemplaza, así no queda dos veces. */}
          {agendadoIgual && (
            <div className="sugerencia-fijo" role="status">
              <span>
                Ya tenés agendado “{describir(agendadoIgual, categoriasPorId, {}).titulo}” para el{' '}
                {fechaCorta(agendadoIgual.fechaVto)} ({formatearMoneda(agendadoIgual.monto, agendadoIgual.moneda)}). ¿Es
                este mismo?
              </span>
              <div className="chips">
                <Chip activo={reemplazar === true} onClick={() => setReemplazar(true)}>
                  Sí, reemplazarlo
                </Chip>
                <Chip activo={reemplazar === false} onClick={() => setReemplazar(false)}>
                  No, es otro
                </Chip>
              </div>
              {reemplazar && <span className="campo-ayuda">Se borra lo agendado y queda el fijo en su lugar.</span>}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Las opciones se despliegan según esta elección: si se agenda, solo
          hace falta la fecha; si ya se pagó, el medio y la fecha. */}
          <Interruptor
            activo={agendar}
            onCambiar={setAgendar}
            // "Agendar" y no "lo pago más adelante": una compra con tarjeta también
            // se paga más adelante, pero ya es un gasto hecho (va con la tarjeta).
            texto={tipo === 'gasto' ? 'Agendar gasto futuro' : 'Agendar cobro futuro'}
            detalle={
              tipo === 'gasto'
                ? // La advertencia de la tarjeta va solo con el switch prendido: el
                  // error es prenderlo por una compra con tarjeta ("la pago después").
                  agendar
                  ? 'Va a la Agenda, en “A pagar”. Si es una compra con tarjeta, apagalo: la compra entra en el resumen.'
                  : 'Para un gasto que no se repite y pagás más adelante (por ejemplo, el service del auto). Si se repite, es un gasto fijo.'
                : agendar
                  ? 'Va a la Agenda, en “A cobrar”, con la fecha en que lo esperás.'
                  : 'Para un cobro que no se repite y llega más adelante (por ejemplo, un trabajo que te van a pagar). Si se repite, es un ingreso fijo.'
            }
          />

          {esPendiente ? (
            <label className="campo">
              <span>{tipo === 'gasto' ? 'Vence el' : 'Lo cobrás el'}</span>
              <input type="date" value={fechaVto} onChange={(e) => setFechaVto(e.target.value)} />
              {fechaVto && fechaVto < hoyTexto && (
                <span className="campo-ayuda alerta">
                  Esa fecha ya pasó: va a quedar como {tipo === 'gasto' ? 'vencido' : 'atrasado'}.
                </span>
              )}
            </label>
          ) : (
            <>
              {bloqueMedio}

              <ElegirFecha
                titulo={fechaTextos.titulo}
                ayuda={fechaTextos.ayuda}
                cuando={cuando}
                onCuando={setCuando}
                fechaOtra={fechaOtra}
                onFechaOtra={setFechaOtra}
                maximo={hoyTexto}
              />

              {preguntaSaldo}

              {resumenVencido && (
                <Interruptor
                  activo={yaPagada}
                  onCambiar={setYaPagadaElegida}
                  texto="Ese resumen ya lo pagué"
                  detalle={
                    yaPagada
                      ? `La compra entra en el resumen que venció el ${fechaCorta(resumenVencido.vto)} y queda como pagada. Si todavía no lo pagaste, desmarcalo y va a aparecer en A pagar.`
                      : `La compra entra en el resumen que venció el ${fechaCorta(resumenVencido.vto)} y se suma a lo que falta pagar. Si ese resumen ya lo pagaste, marcalo.`
                  }
                />
              )}

              {/* Las cuotas van después de la fecha: sus fechas y la sugerencia de
              cuántas ya pagaste salen de la fecha de compra. */}
              {puedeCuotas && (
                <BloqueCuotas
                  cuotas={cuotas}
                  cuotasOtra={cuotasOtra}
                  cuotasElegidas={cuotasElegidas}
                  onCuotas={(n) => {
                    setCuotas(n)
                    setCuotasOtra(null)
                  }}
                  onOtra={setCuotasOtra}
                  monto={parsearMonto(montoTexto)}
                  moneda={moneda}
                  yaPague={yaPague}
                  onYaPague={(activo) => {
                    setYaPague(activo)
                    // Al prenderlo, propone las que caen en resúmenes ya vencidos.
                    if (activo && !pagadasTexto && sugeridas > 0) setPagadasTexto(String(sugeridas))
                  }}
                  sugeridas={sugeridas}
                  fechaCompra={fechaCompra}
                  mostrarYaPague={mostrarYaPague}
                  pagadasTexto={pagadasTexto}
                  onPagadas={setPagadasTexto}
                  pagadasAntes={pagadasAntes}
                />
              )}
            </>
          )}
        </>
      )}

      {/* Una compra con tarjeta que parece un fijo que ya se carga solo: aviso, sin frenar. */}
      {cargoIgual && (
        <p className="aviso-info" role="status">
          <IconFijo /> “{cargoIgual.fijo.concepto || 'Ese fijo'}” ya se carga solo en la {medioElegido.nombre} el{' '}
          {fechaCorta(cargoIgual.fecha)}. Si es otro gasto, seguí nomás.
        </p>
      )}

      {/* Editar el pago de un fijo con otro monto: ¿vale desde ahora? */}
      {original && montoEditado && !fichaDelOriginal.aproximado && (
        <Bloque
          titulo={`¿Actualizo el monto del fijo desde ahora? Antes era ${formatearMoneda(original.monto, original.moneda)}.`}
        >
          <div className="chips">
            <Chip activo={cambioMonto === true} onClick={() => setCambioMonto(true)}>
              Sí, desde ahora
            </Chip>
            <Chip activo={cambioMonto === false} onClick={() => setCambioMonto(false)}>
              No, solo esta vez
            </Chip>
          </div>
        </Bloque>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="boton-primario">
        {original
          ? 'Guardar cambios'
          : esFijo
            ? tipo === 'gasto'
              ? 'Guardar gasto fijo'
              : 'Guardar ingreso fijo'
            : esPendiente
              ? tipo === 'gasto'
                ? 'Agendar pago'
                : 'Agendar cobro'
              : tipo === 'gasto'
                ? 'Guardar gasto'
                : 'Guardar ingreso'}
      </button>
    </form>
  )
}

// "En cuotas" (PR #20): las más usadas de un toque y "Otra" para escribirla.
// El monto de arriba es el TOTAL de la compra (con intereses, si tiene): cada
// cuota es el total dividido por la cantidad.
function BloqueCuotas({
  cuotas,
  cuotasOtra,
  cuotasElegidas,
  onCuotas,
  onOtra,
  monto,
  moneda,
  yaPague,
  onYaPague,
  pagadasTexto,
  onPagadas,
  pagadasAntes,
  sugeridas,
  fechaCompra,
  mostrarYaPague,
}) {
  const valida = Number.isInteger(cuotasElegidas) && cuotasElegidas >= 2 && cuotasElegidas <= 60
  const valores = valida && monto > 0 ? valoresDeCuotas(monto, cuotasElegidas) : null
  const resto = valores ? valores.slice(pagadasAntes).reduce((a, b) => a + b, 0) : 0
  const soloNumeros = (texto) => texto.replace(/\D/g, '').slice(0, 2)
  // "18/12/26": la fecha de la primera y la última cuota que se cargan, así no hay que contar meses.
  const diaCorto = (f) => f.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', year: '2-digit' })
  const fechas =
    valida && fechaCompra && pagadasAntes < cuotasElegidas
      ? armarCuotas({ total: cuotasElegidas, cuotas: cuotasElegidas, fecha: fechaCompra, pagadasAntes })
      : null

  return (
    <Bloque titulo="Cuotas">
      <div className="chips">
        {OPCIONES_CUOTAS.map((n) => (
          <Chip key={n} activo={cuotasOtra === null && cuotas === n} onClick={() => onCuotas(n)}>
            {n === 1 ? '1 pago' : n}
          </Chip>
        ))}
        <Chip activo={cuotasOtra !== null} onClick={() => onOtra(cuotasOtra ?? '')}>
          Otra
        </Chip>
      </div>
      {cuotasOtra !== null && (
        <label className="campo">
          <span>¿En cuántas cuotas?</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ej.: 18"
            value={cuotasOtra}
            autoFocus
            onChange={(e) => onOtra(soloNumeros(e.target.value))}
          />
        </label>
      )}
      {valores && (
        <p className="campo-ayuda">
          {cuotasElegidas} cuotas de {formatearMoneda(valores[0], moneda)}. El monto de arriba es el total de la compra,
          con los intereses si tiene.
        </p>
      )}
      {cuotasElegidas > 1 && mostrarYaPague && (
        <Interruptor
          activo={yaPague}
          onCambiar={onYaPague}
          texto="Ya pagué algunas cuotas"
          detalle={
            yaPague
              ? valores && pagadasAntes > 0 && pagadasAntes < cuotasElegidas
                ? `Se cargan solo las que faltan: de la cuota ${pagadasAntes + 1}${fechas ? ` (${diaCorto(fechas[0].fecha)})` : ''} a la ${cuotasElegidas}${fechas ? ` (${diaCorto(fechas.at(-1).fecha)})` : ''}, ${formatearMoneda(resto, moneda)} en total.`
                : 'Indicá cuántas ya pagaste.'
              : 'Algunas cuotas de esta compra ya vencieron. Si las pagaste antes de usar la app, prendelo y se cargan solo las que faltan.'
          }
        />
      )}
      {cuotasElegidas > 1 && mostrarYaPague && yaPague && (
        <label className="campo">
          <span>¿Cuántas cuotas ya pagaste?</span>
          {sugeridas > 0 && (
            <span className="campo-ayuda">
              Según las fechas, {sugeridas === 1 ? 'ya venció 1 resumen' : `ya vencieron ${sugeridas} resúmenes`} con
              cuotas de esta compra.
            </span>
          )}
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ej.: 4"
            value={pagadasTexto}
            onChange={(e) => onPagadas(soloNumeros(e.target.value))}
          />
        </label>
      )}
    </Bloque>
  )
}
