import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { formatearEntradaMonto, formatearMoneda, montoATexto, parsearMonto } from '../services/formato.js'
import { confirmarResumen, ID_CARGOS_TARJETA } from '../services/gastosService.js'
import { ordenarCategorias } from '../services/opciones.js'
import { totalPesosDolares } from '../services/presentacion.js'
import {
  diferenciaACargar,
  diferenciaPago,
  propioDelBanco,
  saldoAnteriorDe,
  totalEsperado,
} from '../services/tarjetas.js'
import DiferenciaResumen from './DiferenciaResumen.jsx'

// Confirmar un resumen con el del banco (PR #18).
//
// Qué resuelve: la app calcula el resumen con lo que cargaste; el banco manda
// el real. Si no coinciden y nadie lo nota, el error se arrastra (el saldo, lo
// gastado por categoría y lo que vas a pagar quedan mal). Por eso, en un
// resumen cerrado, primero se confirma y después se paga.
//
// Cómo: muestra lo esperado (compras − descuentos + saldo anterior sin pagar).
// "Sí, coincide" confirma de un toque. "No, mi resumen dice otro monto" pide el total del
// banco y, por cada diferencia, qué fue: se carga en el mismo momento (un gasto
// que faltaba, cargos, un descuento), así después de confirmar todo da justo.
// También es "Modificar" de un resumen ya confirmado.
export default function ConfirmarResumen({ item, onListo, onRevisarCompras }) {
  const { uid, categorias } = useDatos()
  const esperado = totalEsperado(item)
  const anterior = saldoAnteriorDe(item)
  const hayAnterior = anterior.ARS > 0 || anterior.USD > 0
  const yaConfirmado = Boolean(item.periodo.totalBanco)
  const [otroMonto, setOtroMonto] = useState(item.confirmacion === 'ok')
  const [textos, setTextos] = useState({ ARS: montoATexto(esperado.ARS), USD: montoATexto(esperado.USD) })
  const [elecciones, setElecciones] = useState({ ARS: null, USD: null })
  const [error, setError] = useState('')

  const categoriasGasto = ordenarCategorias(categorias, 'gasto').filter((c) => !c.archivada)
  const otros = categorias.find((c) => c.tipo === 'gasto' && c.protegida)
  const banco = {
    ARS: textos.ARS === '' ? 0 : parsearMonto(textos.ARS),
    USD: textos.USD === '' ? 0 : parsearMonto(textos.USD),
  }
  const difs = {
    ARS: Number.isNaN(banco.ARS) ? 0 : diferenciaPago(banco.ARS, esperado.ARS),
    USD: Number.isNaN(banco.USD) ? 0 : diferenciaPago(banco.USD, esperado.USD),
  }
  const revisando = otroMonto && ['ARS', 'USD'].some((m) => difs[m] !== 0 && elecciones[m]?.motivo === 'revisar')

  function confirmar(totalBanco, gastos = [], descuentos = []) {
    try {
      onListo(confirmarResumen(uid, { item, totalBanco, saldoAnterior: anterior, gastos, descuentos, categorias }))
    } catch (err) {
      setError(err.message)
    }
  }

  function confirmarOtro(e) {
    e.preventDefault()
    setError('')
    if (Number.isNaN(banco.ARS) || Number.isNaN(banco.USD) || banco.ARS < 0 || banco.USD < 0)
      return setError('Revisá los montos.')
    const gastos = []
    const descuentos = []
    for (const moneda of ['ARS', 'USD']) {
      const cargar = diferenciaACargar(difs[moneda], moneda, elecciones[moneda], {
        cargos: ID_CARGOS_TARJETA,
        otros: otros?.id,
      })
      if (cargar.error) return setError(cargar.error)
      if (cargar.gasto) gastos.push(cargar.gasto)
      if (cargar.descuento) descuentos.push(cargar.descuento)
    }
    confirmar(banco, gastos, descuentos)
  }

  return (
    <div className="form-carga">
      {item.confirmacion === 'cambio' && (
        <p className="aviso" role="status">
          <strong>! Cambió desde que lo confirmaste.</strong> Tu resumen decía{' '}
          {totalPesosDolares(propioDelBanco(item.periodo))} por las compras de este período y lo que cargaste ahora suma{' '}
          {totalPesosDolares(item.total)}. Puede ser una compra que cargaste o corregiste después.
        </p>
      )}

      {/* La cuenta, con números: así se entiende qué se compara con el resumen. */}
      <dl className="cuenta-resumen">
        <div>
          <dt>Lo que cargaste</dt>
          <dd>{totalPesosDolares(item.total)}</dd>
        </div>
        {hayAnterior && (
          <>
            <div>
              <dt>Saldo anterior sin pagar</dt>
              <dd>{totalPesosDolares(anterior)}</dd>
            </div>
            <div className="cuenta-resumen-total">
              <dt>Total</dt>
              <dd>{totalPesosDolares(esperado)}</dd>
            </div>
          </>
        )}
      </dl>
      {hayAnterior && (
        <p className="campo-ayuda">
          Tu resumen suma lo que quedó sin pagar del anterior. Al pagar, se cancela primero lo más viejo.
        </p>
      )}

      {!otroMonto ? (
        <>
          <p className="subtitulo">¿Coincide con el total de tu resumen?</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="boton-primario" onClick={() => confirmar(esperado)}>
            Sí, coincide
          </button>
          <button type="button" className="boton-secundario" onClick={() => setOtroMonto(true)}>
            No, mi resumen dice otro monto
          </button>
        </>
      ) : (
        <form className="form-carga" onSubmit={confirmarOtro} noValidate>
          <p className="subtitulo">¿Qué total dice tu resumen?</p>
          {['ARS', 'USD'].map((moneda) => (
            <div key={moneda} className="parte-resumen">
              <label className="campo">
                <span>{moneda === 'USD' ? 'Total en dólares (si tiene)' : 'Total en pesos'}</span>
                <span className="fila-monto chica">
                  <span className="monto-simbolo" aria-hidden="true">
                    {moneda === 'USD' ? 'US$' : '$'}
                  </span>
                  <input
                    className="monto-input"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={textos[moneda]}
                    onChange={(e) =>
                      setTextos((t) => ({ ...t, [moneda]: formatearEntradaMonto(e.target.value, t[moneda]) }))
                    }
                  />
                </span>
              </label>
              {difs[moneda] !== 0 && (
                <DiferenciaResumen
                  dif={difs[moneda]}
                  moneda={moneda}
                  eleccion={elecciones[moneda] ?? {}}
                  onCambiar={(el) => setElecciones((prev) => ({ ...prev, [moneda]: el }))}
                  categoriasGasto={categoriasGasto}
                  textos={{
                    mas: (plata) => `Tu resumen dice ${plata} más de lo que cargaste. ¿Qué fue?`,
                    menos: (plata) => `Tu resumen dice ${plata} menos de lo que cargaste. ¿Qué pasó?`,
                  }}
                />
              )}
              {difs[moneda] === 0 && banco[moneda] > 0 && (
                <p className="etiqueta-pagado">
                  ✓ Coincide con lo que cargaste ({formatearMoneda(banco[moneda], moneda)})
                </p>
              )}
            </div>
          ))}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {revisando ? (
            <div className="aviso" role="status">
              <p>Revisá las compras del resumen y corregí o borrá la que sobra. Después volvé a confirmar.</p>
              <button type="button" className="boton-secundario" onClick={onRevisarCompras}>
                Ver las compras del resumen
              </button>
            </div>
          ) : (
            <button type="submit" className="boton-primario">
              {yaConfirmado ? 'Guardar' : 'Confirmar resumen'}
            </button>
          )}
        </form>
      )}
    </div>
  )
}
