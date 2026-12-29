import { useState } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { fechaAInput, fechaCorta, fechaDesdeInput, formatearMoneda } from '../services/formato.js'
import { guardarPeriodo } from '../services/gastosService.js'
import {
  conAnteriores,
  necesitaConfirmar,
  propioDelBanco,
  saldoAnteriorDe,
  validarFechasResumen,
} from '../services/tarjetas.js'
import FechasResumen, { AYUDA_FECHAS } from './FechasResumen.jsx'
import { totalPesosDolares } from '../services/presentacion.js'

const dosCifras = (n) => String(n).padStart(2, '0')
const diaMes = (f) => `${dosCifras(f.getDate())}/${dosCifras(f.getMonth() + 1)}`

// Un resumen de una tarjeta: sus fechas (para cargarlas o corregirlas) y las
// compras que lo forman. Sin `periodo`, es "Cargar fechas" de una tarjeta que
// todavía no tiene ninguna.
// `pendiente`: lo que falta pagar de este resumen (null si no falta nada).
// Un resumen cerrado se confirma con el del banco antes de pagarlo (PR #18):
// `onConfirmar(pendiente)` abre ConfirmarResumen. `onYaPagado` (solo vencidos):
// lo pagado antes de usar la app, que no necesita confirmarse.
export default function DetallePeriodo({
  medio,
  periodo,
  datos,
  categoriasPorId,
  pendiente,
  onPagar,
  onConfirmar,
  onYaPagado,
  onListo,
}) {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  const inicial = {
    cierre: periodo ? fechaAInput(periodo.cierre) : '',
    vto: periodo ? fechaAInput(periodo.vto) : '',
  }
  const [fechas, setFechas] = useState(inicial)
  const [error, setError] = useState('')
  // Las fechas se leen en una línea; los campos aparecen recién con "Editar
  // fechas". Si la tarjeta todavía no tiene fechas, se cargan directamente.
  const [editando, setEditando] = useState(!periodo)
  const cambio = fechas.cierre !== inicial.cierre || fechas.vto !== inicial.vto
  // Ya pagado: corregir las fechas puede mover compras a otro resumen. Se confirma antes.
  const tieneCompras = datos && (datos.ARS > 0 || datos.USD > 0)
  const yaPagado = Boolean(periodo) && !pendiente && (tieneCompras || periodo.pagadoAntes)
  const [confirmando, setConfirmando] = useState(false)

  function guardar(e) {
    e.preventDefault()
    const cierre = fechas.cierre ? fechaDesdeInput(fechas.cierre) : null
    const vto = fechas.vto ? fechaDesdeInput(fechas.vto) : null
    const problema = validarFechasResumen(cierre, vto)
    if (problema) return setError(problema)
    if (yaPagado && !confirmando) return setConfirmando(true)
    try {
      // Escritura optimista: cerramos y avisamos si el servidor la rechaza.
      guardarPeriodo(uid, medio.id, periodo?.clave ?? null, { cierre, vto }).catch((err) =>
        mostrarAviso({ mensaje: `No se pudieron guardar las fechas: ${err.message}`, error: true }),
      )
      mostrarAviso({ mensaje: 'Fechas guardadas' })
      onListo()
    } catch (err) {
      setError(err.message)
    }
  }

  function cancelarEdicion() {
    setFechas(inicial)
    setError('')
    setConfirmando(false)
    setEditando(false)
  }

  const confirmar = necesitaConfirmar(pendiente)
  const anterior = saldoAnteriorDe(pendiente)
  const hayAnterior = anterior.ARS > 0 || anterior.USD > 0

  return (
    <div className="form-carga">
      {pendiente && !pendiente.abierto && (
        <EstadoConfirmacion item={pendiente} onConfirmar={() => onConfirmar(pendiente)} />
      )}
      {pendiente && (
        <>
          <button
            type="button"
            className={confirmar ? 'boton-secundario' : 'boton-primario'}
            disabled={confirmar}
            onClick={() => onPagar(conAnteriores(pendiente))}
          >
            Pagar resumen · {totalPesosDolares(conAnteriores(pendiente).montos)}
          </button>
          {hayAnterior && (
            <p className="campo-ayuda">Incluye {totalPesosDolares(anterior)} del resumen anterior sin pagar.</p>
          )}
        </>
      )}
      {pendiente?.vencido && onYaPagado && (
        <button type="button" className="boton-texto" onClick={() => onYaPagado(pendiente)}>
          Ya estaba pagado (lo pagué antes de usar la app)
        </button>
      )}
      {yaPagado && <p className="etiqueta-pagado">✓ Este resumen está pagado</p>}

      {!periodo && (
        <p className="texto-suave">
          ¿Cuándo cierra y vence el próximo resumen de <strong>{medio.nombre}</strong>?
        </p>
      )}
      {!editando ? (
        <div className="fechas-resumen">
          <p>
            Cierra el <strong>{diaMes(periodo.cierre)}</strong> y vence el <strong>{diaMes(periodo.vto)}</strong>
          </p>
          <button type="button" className="boton-secundario acento" onClick={() => setEditando(true)}>
            Editar fechas
          </button>
        </div>
      ) : (
        <form onSubmit={guardar} noValidate className="form-carga">
          <FechasResumen cierre={fechas.cierre} vto={fechas.vto} onCambiar={setFechas} />
          <p className="campo-ayuda">{AYUDA_FECHAS}</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {confirmando ? (
            <div className="detalle-confirmar" role="alert">
              <p>
                Este resumen ya está pagado. Si cambiás las fechas, algunas compras pueden pasar a otro resumen y quedar
                pendientes. ¿Guardar igual?
              </p>
              <div className="grilla-2">
                <button type="button" className="boton-secundario" onClick={() => setConfirmando(false)}>
                  Cancelar
                </button>
                <button type="submit" className="boton-primario">
                  Sí, guardar
                </button>
              </div>
            </div>
          ) : periodo ? (
            <div className="grilla-2">
              <button type="button" className="boton-secundario" onClick={cancelarEdicion}>
                Cancelar
              </button>
              <button type="submit" className="boton-secundario acento" disabled={!cambio}>
                Guardar fechas
              </button>
            </div>
          ) : (
            <button type="submit" className="boton-primario">
              Cargar fechas
            </button>
          )}
        </form>
      )}

      {periodo && datos && (
        <>
          <div className="seccion-titulo">
            <h3 className="subtitulo">Compras</h3>
            <span className="seccion-total">{totalPesosDolares(datos)}</span>
          </div>
          {/* Si algo no se paga en este resumen, la cuenta se muestra: así se
              entiende por qué "Pagar" no es igual al total de las compras. */}
          {pendiente && datos.compras.length > 0 && <CuentaDelPago datos={datos} pendiente={pendiente} />}
          {datos.compras.length === 0 ? (
            <p className="texto-suave chico">Todavía no hay compras en este resumen.</p>
          ) : (
            <ul className="lista compras-periodo">
              {datos.compras.map((m) =>
                m.tipo === 'descuento' ? (
                  <li key={m.id} className="compra-periodo">
                    <span className="texto-suave chico">{fechaCorta(m.fecha)}</span>
                    <span className="compra-periodo-nombre">
                      {m.concepto ? `Descuento o reintegro · ${m.concepto}` : 'Descuento o reintegro'}
                    </span>
                    <span className="compra-periodo-monto positivo">−{formatearMoneda(m.monto, m.moneda)}</span>
                  </li>
                ) : (
                  <li key={m.id} className="compra-periodo">
                    <span className="texto-suave chico">{fechaCorta(m.fecha)}</span>
                    <span className="compra-periodo-nombre">
                      {m.concepto || categoriasPorId[m.categoriaId]?.nombre || 'Sin categoría'}
                      {m.compra && (
                        <span className="etiqueta-suave">
                          {' '}
                          · {m.compra.cuota}/{m.compra.cuotas}
                        </span>
                      )}
                      {m.yaPagada && <span className="etiqueta-suave"> · ya pagada</span>}
                      {/* Fijo con tarjeta que todavía no venció: se carga solo ese día. */}
                      {m.estimado && (
                        <span className="etiqueta-suave"> · fijo, se carga solo el {fechaCorta(m.fecha)}</span>
                      )}
                    </span>
                    <span className="compra-periodo-monto">
                      {m.estimado && '≈ '}
                      {formatearMoneda(m.monto, m.moneda)}
                    </span>
                  </li>
                ),
              )}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// Arriba del panel de un resumen cerrado: si falta confirmarlo, si cambió desde
// que se confirmó, o "✓ Confirmado" con "Modificar".
function EstadoConfirmacion({ item, onConfirmar }) {
  if (item.confirmacion === 'ok') {
    return (
      <div className="estado-confirmacion">
        <span className="etiqueta-pagado">✓ Total confirmado</span>
        <button type="button" className="boton-texto" onClick={onConfirmar}>
          Modificar
        </button>
      </div>
    )
  }
  return (
    <div className="estado-confirmacion columna">
      {item.confirmacion === 'cambio' ? (
        <p className="alerta-texto">
          ! Cambió desde que lo confirmaste: tu resumen decía {totalPesosDolares(propioDelBanco(item.periodo))} y lo que
          cargaste ahora suma {totalPesosDolares(item.total)}.
        </p>
      ) : (
        <p className="texto-suave">
          Antes de pagar, confirmá que lo que cargaste coincide con el total de tu resumen. Así los errores no se
          arrastran al mes siguiente.
        </p>
      )}
      <button type="button" className="boton-primario" onClick={onConfirmar}>
        {item.confirmacion === 'cambio' ? 'Confirmar de nuevo' : 'Confirmar resumen'}
      </button>
    </div>
  )
}

// "Compras $ 40.000 − Ya pagadas $ 10 − Pagos $ 0 = Falta pagar $ 39.990".
// Se muestra solo si lo que falta no es igual al total (si no, no aporta).
function CuentaDelPago({ datos, pendiente }) {
  const yaPagado = datos.yaPagado ?? { ARS: 0, USD: 0 }
  const pagos = pendiente.cubierto ?? { ARS: 0, USD: 0 }
  const hay = (x) => x.ARS > 0 || x.USD > 0
  if (!hay(yaPagado) && !hay(pagos)) return null
  return (
    <dl className="cuenta-resumen">
      <div>
        <dt>Compras</dt>
        <dd>{totalPesosDolares(datos)}</dd>
      </div>
      {hay(yaPagado) && (
        <div>
          <dt>Marcadas como ya pagadas</dt>
          <dd>−{totalPesosDolares(yaPagado)}</dd>
        </div>
      )}
      {hay(pagos) && (
        <div>
          <dt>Ya pagaste</dt>
          <dd>−{totalPesosDolares(pagos)}</dd>
        </div>
      )}
      <div className="cuenta-resumen-total">
        <dt>Falta pagar</dt>
        <dd>{totalPesosDolares(pendiente.soloEste ?? pendiente.montos)}</dd>
      </div>
    </dl>
  )
}
