import { useEffect, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import {
  crearCategoria,
  crearMedioPago,
  actualizarMovimiento,
  crearMovimiento,
  crearSubcategoria,
  escucharMovimientos,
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
  buscarPorNombre,
  colorSiguiente,
  mediosDisponibles,
  opcionesVisibles,
  ordenarCategorias,
} from '../services/opciones.js'
import { textosFecha } from '../services/presentacion.js'
import CrearMedioPago from './CrearMedioPago.jsx'
import CrearOpcion from './CrearOpcion.jsx'
import ElegirFecha from './ElegirFecha.jsx'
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
export default function FormularioMovimiento({ onGuardado, original = null }) {
  const { uid, categorias, mediosPago, periodos, perfil } = useDatos()

  // Valores iniciales: se calculan una sola vez, al abrir el panel.
  const [inicial] = useState(() => {
    if (original) return valoresDe(original)
    const tipo = perfil.ultimaCarga?.tipo === 'ingreso' ? 'ingreso' : 'gasto'
    const moneda = MONEDAS.includes(perfil.ultimaCarga?.moneda) ? perfil.ultimaCarga.moneda : 'ARS'
    return { tipo, moneda, ...preferidos(perfil, categorias, mediosPago, tipo) }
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
  // Cuotas (PR #20), solo para gastos con tarjeta de crédito.
  const [cuotas, setCuotas] = useState(inicial.cuotas ?? 1)
  const [cuotasOtra, setCuotasOtra] = useState(
    OPCIONES_CUOTAS.includes(inicial.cuotas ?? 1) ? null : String(inicial.cuotas), // null: eligió una de las comunes
  )
  const [yaPague, setYaPague] = useState((inicial.pagadasAntes ?? 0) > 0)
  const [pagadasTexto, setPagadasTexto] = useState(inicial.pagadasAntes ? String(inicial.pagadasAntes) : '')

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
  const medioElegido = mediosPago.find((m) => m.id === medioPagoId)
  const esPendiente = agendar
  const fechaTextos = textosFecha(tipo, medioElegido)
  // En cuotas: solo un gasto ya hecho con tarjeta de crédito.
  const puedeCuotas = tipo === 'gasto' && !esPendiente && medioElegido?.tipo === 'credito'
  const cuotasElegidas = !puedeCuotas ? 1 : cuotasOtra === null ? cuotas : Number(cuotasOtra)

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
  const mostrarYaPague = sugeridas > 0 || (inicial.pagadasAntes ?? 0) > 0
  const pagadasAntes = puedeCuotas && cuotasElegidas > 1 && mostrarYaPague && yaPague ? Number(pagadasTexto || 0) : 0
  const resumenVencido = (() => {
    // En cuotas, lo ya pagado se indica con "Ya pagué algunas cuotas".
    if (tipo !== 'gasto' || esPendiente || medioElegido?.tipo !== 'credito' || cuotasElegidas > 1) return null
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

  function nuevoMedio(datos) {
    // Mismo nombre y mismo tipo = el mismo medio. Con distinto tipo son dos
    // medios distintos (ej.: Mercado Pago billetera y Mercado Pago crédito).
    const existente = buscarPorNombre(mediosPago, datos.nombre, (m) => m.tipo === datos.tipo)
    if (existente) {
      if (existente.archivado) siFalla(reactivarMedioPago(uid, existente.id))
      avisar('medio', `Ya tenías "${existente.nombre}": lo elegimos.`)
      setMedioPagoId(existente.id)
    } else {
      const { id, listo } = crearMedioPago(uid, datos)
      siFalla(listo)
      avisar('medio', '')
      setMedioPagoId(id)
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
    if (!esPendiente && !medioPagoId) {
      return setError(tipo === 'gasto' ? 'Elegí con qué pagaste.' : 'Elegí dónde entró la plata.')
    }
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
        const listo = actualizarMovimiento(uid, original, datos, { medio })
        onGuardado({ id: original.id, tipo, estado, categoriaId, listo, editado: true })
      } else {
        const { id, listo } = crearMovimiento(uid, datos, { medio })
        onGuardado({ id, tipo, estado, categoriaId, listo })
      }
    } catch (err) {
      setError(err.message)
    }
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
              : 'Prendelo para agendar algo que todavía tenés que pagar (por ejemplo, la luz que aún no vence).'
            : agendar
              ? 'Va a la Agenda, en “A cobrar”, con la fecha en que lo esperás.'
              : 'Prendelo para agendar algo que todavía tenés que cobrar (por ejemplo, el sueldo del mes que viene).'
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
          <Bloque titulo={tipo === 'gasto' ? 'Medio de pago' : '¿Dónde entró la plata?'} nota={notas.medio}>
            <div className="chips">
              {medios.map((m) => (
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
            {creando === 'medio' && (
              <CrearMedioPago
                permitirCredito={tipo === 'gasto'}
                onCrear={nuevoMedio}
                onCancelar={() => setCreando(null)}
              />
            )}
          </Bloque>

          <ElegirFecha
            titulo={fechaTextos.titulo}
            ayuda={fechaTextos.ayuda}
            cuando={cuando}
            onCuando={setCuando}
            fechaOtra={fechaOtra}
            onFechaOtra={setFechaOtra}
            maximo={hoyTexto}
          />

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

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="boton-primario">
        {original
          ? 'Guardar cambios'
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
