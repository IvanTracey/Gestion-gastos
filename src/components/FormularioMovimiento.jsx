import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import {
  crearCategoria,
  crearMedioPago,
  crearMovimiento,
  crearSubcategoria,
  MONEDAS,
  reactivarCategoria,
  reactivarMedioPago,
  reactivarSubcategoria,
} from '../services/gastosService.js'
import { ayer, fechaAInput, fechaDesdeInput, formatearEntradaMonto, parsearMonto } from '../services/formato.js'
import {
  buscarPorNombre,
  colorSiguiente,
  mediosDisponibles,
  opcionesVisibles,
  ordenarCategorias,
} from '../services/opciones.js'
import CrearMedioPago from './CrearMedioPago.jsx'
import CrearOpcion from './CrearOpcion.jsx'
import { Bloque, Chip, Segmentado } from './Opciones.jsx'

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

// Formulario de carga rápida de gastos e ingresos.
// Se monta cada vez que se abre el panel, así arranca limpio con los últimos
// valores usados. `onGuardado` recibe { id, tipo, estado, categoriaId, listo }.
export default function FormularioMovimiento({ onGuardado }) {
  const { uid, categorias, mediosPago, perfil } = useDatos()

  // Valores iniciales: se calculan una sola vez, al abrir el panel.
  const [inicial] = useState(() => {
    const tipo = perfil.ultimaCarga?.tipo === 'ingreso' ? 'ingreso' : 'gasto'
    const moneda = MONEDAS.includes(perfil.ultimaCarga?.moneda) ? perfil.ultimaCarga.moneda : 'ARS'
    return { tipo, moneda, ...preferidos(perfil, categorias, mediosPago, tipo) }
  })

  const [tipo, setTipo] = useState(inicial.tipo)
  const [montoTexto, setMontoTexto] = useState('')
  const [moneda, setMoneda] = useState(inicial.moneda)
  const [categoriaId, setCategoriaId] = useState(inicial.categoriaId)
  const [subcategoriaId, setSubcategoriaId] = useState(null)
  const [concepto, setConcepto] = useState('')
  const [medioPagoId, setMedioPagoId] = useState(inicial.medioPagoId)
  const [pagado, setPagado] = useState(true)
  const [fechaVto, setFechaVto] = useState('')
  const [cuando, setCuando] = useState('hoy') // 'hoy' | 'ayer' | 'otra'
  const [fechaOtra, setFechaOtra] = useState(() => fechaAInput(new Date()))

  // Qué se está creando en línea: null | 'categoria' | 'subcategoria' | 'medio'
  const [creando, setCreando] = useState(null)
  const [verTodas, setVerTodas] = useState(false)
  const [notas, setNotas] = useState({}) // avisos chicos por bloque
  const [error, setError] = useState('')

  const ordenadas = ordenarCategorias(categorias, tipo)
  const visibles = verTodas ? ordenadas : opcionesVisibles(ordenadas, categoriaId, CATEGORIAS_A_LA_VISTA)
  const hayMas = ordenadas.length > CATEGORIAS_A_LA_VISTA
  const categoria = categorias.find((c) => c.id === categoriaId)
  const subcategorias = (categoria?.subcategorias ?? []).filter((s) => !s.archivada)
  const medios = mediosDisponibles(mediosPago, tipo)
  // Con tarjeta de crédito no se pregunta "¿Ya lo pagaste?": la compra ya se hizo
  // y se paga con el resumen. Se guarda como pagada (con impacto 0 en el saldo).
  const conCredito = mediosPago.find((m) => m.id === medioPagoId)?.tipo === 'credito'
  const esPendiente = tipo === 'gasto' && !pagado && !conCredito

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
  function guardar(e) {
    e.preventDefault()
    setError('')

    const monto = parsearMonto(montoTexto)
    if (!(monto > 0)) return setError('Ingresá el monto.')
    if (!categoriaId) return setError('Elegí una categoría.')
    if (!medioPagoId) return setError(tipo === 'gasto' ? 'Elegí con qué pagaste.' : 'Elegí dónde entró la plata.')
    if (esPendiente && !fechaVto) return setError('Indicá cuándo vence.')
    if (!esPendiente && cuando === 'otra' && !fechaOtra) return setError('Elegí la fecha.')

    // Un pendiente lleva la fecha de hoy; al marcarlo como pagado se reemplaza
    // por la fecha del pago.
    const fecha =
      esPendiente || cuando === 'hoy' ? new Date() : cuando === 'ayer' ? ayer() : fechaDesdeInput(fechaOtra)

    try {
      const medio = mediosPago.find((m) => m.id === medioPagoId)
      const estado = esPendiente ? 'pendiente' : 'pagado'
      const { id, listo } = crearMovimiento(
        uid,
        {
          tipo,
          monto,
          moneda,
          fecha,
          concepto: concepto.trim(),
          categoriaId,
          subcategoriaId,
          medioPagoId,
          estado,
          fechaVto: esPendiente ? fechaDesdeInput(fechaVto) : null,
        },
        { medio },
      )
      onGuardado({ id, tipo, estado, categoriaId, listo })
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
          autoFocus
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

      <Bloque titulo={tipo === 'gasto' ? 'Medio de pago' : '¿Dónde entró la plata?'} nota={notas.medio}>
        <div className="chips">
          {medios.map((m) => (
            <Chip key={m.id} activo={m.id === medioPagoId} onClick={() => setMedioPagoId(m.id)}>
              {m.nombre}
              {m.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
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

      {tipo === 'gasto' && !conCredito && (
        <Bloque titulo="¿Ya lo pagaste?">
          <Segmentado
            className="ancho-completo"
            etiqueta="¿Ya lo pagaste?"
            valor={pagado ? 'si' : 'no'}
            onCambiar={(v) => setPagado(v === 'si')}
            opciones={[
              { valor: 'si', texto: 'Sí' },
              { valor: 'no', texto: 'No, queda pendiente' },
            ]}
          />
        </Bloque>
      )}

      {esPendiente ? (
        <label className="campo">
          <span>Vence el</span>
          <input type="date" value={fechaVto} onChange={(e) => setFechaVto(e.target.value)} />
        </label>
      ) : (
        <Bloque titulo="Fecha">
          <div className="chips">
            <Chip activo={cuando === 'hoy'} onClick={() => setCuando('hoy')}>
              Hoy
            </Chip>
            <Chip activo={cuando === 'ayer'} onClick={() => setCuando('ayer')}>
              Ayer
            </Chip>
            <Chip activo={cuando === 'otra'} onClick={() => setCuando('otra')}>
              Otra
            </Chip>
          </div>
          {cuando === 'otra' && (
            <input
              type="date"
              className="input-fecha"
              aria-label="Fecha"
              value={fechaOtra}
              onChange={(e) => setFechaOtra(e.target.value)}
            />
          )}
        </Bloque>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="boton-primario">
        {esPendiente ? 'Guardar pendiente' : tipo === 'gasto' ? 'Guardar gasto' : 'Guardar ingreso'}
      </button>
    </form>
  )
}
