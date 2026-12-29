import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { cambiosAlEditar, FRECUENCIAS, montoVigente, textoFrecuencia } from '../services/fijos.js'
import {
  fechaAInput,
  fechaDesdeInput,
  formatearEntradaMonto,
  formatearMoneda,
  montoATexto,
  parsearMonto,
} from '../services/formato.js'
import { ordenarCategorias } from '../services/opciones.js'
import { Bloque, Chip, Interruptor } from './Opciones.jsx'

// Editar la ficha de un fijo. Los cambios valen desde el próximo vencimiento:
// lo ya pagado queda como está (ver cambiosAlEditar en fijos.js).
// El tipo y la moneda no se cambian: el historial dejaría de poder compararse.
export default function EditarFijo({ fijo, proximo, vencidos, hoy, onGuardar }) {
  const { categorias, mediosPago } = useDatos()
  const esGasto = fijo.tipo === 'gasto'
  const montoActual = montoVigente(fijo, proximo)
  const [montoTexto, setMontoTexto] = useState(() => montoATexto(montoActual))
  const [concepto, setConcepto] = useState(fijo.concepto ?? '')
  const [categoriaId, setCategoriaId] = useState(fijo.categoriaId)
  const [subcategoriaId, setSubcategoriaId] = useState(fijo.subcategoriaId ?? null)
  const [frecuencia, setFrecuencia] = useState(fijo.frecuencia)
  const [fechaTexto, setFechaTexto] = useState(() => fechaAInput(proximo))
  const [aproximado, setAproximado] = useState(fijo.aproximado)
  const [tarjetaId, setTarjetaId] = useState(fijo.medioPagoId ?? null)
  const [error, setError] = useState('')

  const actual = categorias.find((c) => c.id === fijo.categoriaId)
  const lista = ordenarCategorias(categorias, fijo.tipo)
  const opciones = actual?.archivada ? [...lista, actual] : lista
  const subcategorias = (categorias.find((c) => c.id === categoriaId)?.subcategorias ?? []).filter(
    (s) => !s.archivada || s.id === fijo.subcategoriaId,
  )
  const tarjetas = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)
  const fecha = fechaTexto ? fechaDesdeInput(fechaTexto) : null
  const monto = parsearMonto(montoTexto)

  function guardar(e) {
    e.preventDefault()
    if (!fecha) return setError(esGasto ? 'Indicá cuándo vence.' : 'Indicá cuándo lo cobrás.')
    const { cambios, error: problema } = cambiosAlEditar(
      fijo,
      {
        concepto: concepto.trim(),
        categoriaId,
        subcategoriaId,
        monto,
        aproximado,
        frecuencia,
        fecha,
        medioPagoId: esGasto ? tarjetaId : null,
      },
      { proximo, vencidos, hoy },
    )
    if (problema) return setError(problema)
    onGuardar(cambios)
  }

  return (
    <form className="form-carga" onSubmit={guardar} noValidate>
      <p className="aviso-info">
        Los cambios valen desde el próximo. Lo que ya {esGasto ? 'pagaste' : 'cobraste'} queda como está.
      </p>

      <label className="campo">
        <span>{fijo.moneda === 'USD' ? 'Monto en dólares' : 'Monto'}</span>
        <input
          className="monto-input chico"
          inputMode="decimal"
          autoComplete="off"
          value={montoTexto}
          onChange={(e) => setMontoTexto(formatearEntradaMonto(e.target.value, montoTexto))}
        />
        {monto > 0 && monto !== montoActual && (
          <span className="campo-ayuda">Antes era {formatearMoneda(montoActual, fijo.moneda)}.</span>
        )}
      </label>

      <label className="campo">
        <span>Concepto (opcional)</span>
        <input value={concepto} maxLength={80} onChange={(e) => setConcepto(e.target.value)} />
      </label>

      <Bloque titulo="Categoría">
        <div className="chips">
          {opciones.map((c) => (
            <Chip
              key={c.id}
              color={c.color}
              activo={c.id === categoriaId}
              onClick={() => {
                setCategoriaId(c.id)
                setSubcategoriaId(null)
              }}
            >
              {c.nombre}
              {c.archivada && <span className="chip-detalle">archivada</span>}
            </Chip>
          ))}
        </div>
      </Bloque>

      {subcategorias.length > 0 && (
        <Bloque titulo="Subcategoría (opcional)">
          <div className="chips">
            {subcategorias.map((s) => (
              <Chip
                key={s.id}
                activo={s.id === subcategoriaId}
                onClick={() => setSubcategoriaId(s.id === subcategoriaId ? null : s.id)}
              >
                {s.nombre}
              </Chip>
            ))}
          </div>
        </Bloque>
      )}

      <Bloque titulo="¿Cada cuánto?">
        <div className="chips">
          {FRECUENCIAS.map((f) => (
            <Chip key={f.valor} activo={f.valor === frecuencia} onClick={() => setFrecuencia(f.valor)}>
              {f.texto}
            </Chip>
          ))}
        </div>
      </Bloque>

      <label className="campo">
        <span>{esGasto ? '¿Cuándo vence el próximo?' : '¿Cuándo cobrás el próximo?'}</span>
        <input type="date" value={fechaTexto} onChange={(e) => setFechaTexto(e.target.value)} />
        {fecha && <span className="campo-ayuda">{textoFrecuencia({ frecuencia, desde: fecha })}.</span>}
      </label>

      {esGasto && tarjetas.length > 0 && (
        <Bloque
          titulo="¿Cómo lo pagás?"
          nota={tarjetaId ? 'Se carga solo en el resumen de esa tarjeta el día que vence.' : null}
        >
          <div className="chips">
            {tarjetas.map((m) => (
              <Chip key={m.id} activo={m.id === tarjetaId} onClick={() => setTarjetaId(m.id)}>
                {m.nombre}
                <span className="chip-detalle">crédito</span>
              </Chip>
            ))}
            <Chip activo={!tarjetaId} onClick={() => setTarjetaId(null)}>
              Otro (lo elijo al pagar)
            </Chip>
          </div>
        </Bloque>
      )}

      <Interruptor
        activo={aproximado}
        onCambiar={setAproximado}
        texto="El monto es aproximado"
        detalle="Prendelo si cambia cada vez (la luz, el gas)."
      />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-primario">
        Guardar cambios
      </button>
    </form>
  )
}
