import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import {
  fechaAInput,
  fechaCorta,
  formatearEntradaMonto,
  formatearMoneda,
  montoATexto,
  parsearMonto,
  resolverFecha,
} from '../services/formato.js'
import { ID_CARGOS_TARJETA, pagarResumen } from '../services/gastosService.js'
import { mediosDisponibles, ordenarCategorias } from '../services/opciones.js'
import { diferenciaPago, montoCubierto } from '../services/tarjetas.js'
import ElegirFecha from './ElegirFecha.jsx'
import { Bloque, Chip, Segmentado } from './Opciones.jsx'

// Qué pudo pasar con la diferencia entre lo pagado y el resumen.
const SI_PAGASTE_MAS = [
  { valor: 'faltante', texto: 'Un gasto que no cargué' },
  { valor: 'cargos', texto: 'Impuestos y cargos de la tarjeta' },
  { valor: 'otros', texto: 'Otros' },
]
const SI_PAGASTE_MENOS = [
  { valor: 'parcial', texto: 'Pagué solo una parte' },
  { valor: 'descuento', texto: 'Me hicieron un descuento' },
  { valor: 'revisar', texto: 'Hay un gasto de más' },
]

// Una parte del pago: los pesos del resumen, o los dólares (que se pueden
// pagar con dólares o con pesos). Si lo pagado no coincide, pregunta qué fue.
function Parte({ moneda, pendiente, parte, onCambiar, categoriasGasto }) {
  const conPesos = moneda === 'USD' && parte.modo === 'pesos'
  const monedaPago = conPesos ? 'ARS' : moneda
  const pagado = parte.texto === '' ? 0 : parsearMonto(parte.texto)
  const dif = conPesos || !(pagado > 0) ? 0 : diferenciaPago(pagado, pendiente)
  const cambiar = (campos) => onCambiar({ ...parte, ...campos })

  return (
    <div className="parte-resumen">
      <div className="parte-resumen-titulo">
        <span>{moneda === 'USD' ? 'Dólares' : 'Pesos'}</span>
        <span className="texto-suave">Falta pagar {formatearMoneda(pendiente, moneda)}</span>
      </div>

      {moneda === 'USD' && (
        <Segmentado
          className="ancho-completo"
          etiqueta="Cómo pagaste los dólares"
          valor={parte.modo}
          onCambiar={(modo) => cambiar({ modo, texto: modo === 'dolares' ? montoATexto(pendiente) : '', motivo: null })}
          opciones={[
            { valor: 'dolares', texto: 'Con dólares' },
            { valor: 'pesos', texto: 'Con pesos' },
          ]}
        />
      )}

      <label className="campo">
        <span>{conPesos ? '¿Cuántos pesos pagaste por esos dólares?' : 'Pagaste'}</span>
        <span className="fila-monto chica">
          <span className="monto-simbolo" aria-hidden="true">
            {monedaPago === 'USD' ? 'US$' : '$'}
          </span>
          <input
            className="monto-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={parte.texto}
            onChange={(e) => cambiar({ texto: formatearEntradaMonto(e.target.value, parte.texto) })}
          />
        </span>
      </label>
      {conPesos && pagado > 0 && (
        <p className="campo-ayuda">
          Cotización: {formatearMoneda(Math.round((pagado / pendiente) * 100) / 100, 'ARS')} por dólar (solo como dato).
        </p>
      )}
      {parte.texto === '' && !conPesos && <p className="campo-ayuda">Si lo dejás vacío, esta parte queda pendiente.</p>}

      {dif !== 0 && (
        <Bloque
          titulo={
            dif > 0
              ? `Pagaste ${formatearMoneda(dif, moneda)} más de lo cargado. ¿Qué fue?`
              : `Pagaste ${formatearMoneda(-dif, moneda)} menos. ¿Qué pasó?`
          }
        >
          <div className="chips">
            {(dif > 0 ? SI_PAGASTE_MAS : SI_PAGASTE_MENOS).map((op) => (
              <Chip key={op.valor} activo={parte.motivo === op.valor} onClick={() => cambiar({ motivo: op.valor })}>
                {op.texto}
              </Chip>
            ))}
          </div>
          {parte.motivo === 'faltante' && (
            <>
              <span className="campo-ayuda">¿De qué categoría era?</span>
              <div className="chips">
                {categoriasGasto.slice(0, 8).map((c) => (
                  <Chip key={c.id} activo={parte.categoriaId === c.id} onClick={() => cambiar({ categoriaId: c.id })}>
                    {c.nombre}
                  </Chip>
                ))}
              </div>
              <input
                placeholder="Concepto (opcional)"
                aria-label="Concepto del gasto que faltaba"
                value={parte.concepto ?? ''}
                maxLength={80}
                onChange={(e) => cambiar({ concepto: e.target.value })}
              />
            </>
          )}
          {parte.motivo === 'cargos' && (
            <p className="campo-ayuda">Se carga un gasto “Impuestos y cargos de tarjeta” por la diferencia.</p>
          )}
          {parte.motivo === 'otros' && <p className="campo-ayuda">Se carga un gasto en “Otros” por la diferencia.</p>}
          {parte.motivo === 'parcial' && (
            <p className="campo-ayuda">
              Lo que falta ({formatearMoneda(-dif, moneda)}) sigue en “A pagar”. Los intereses aparecen en el próximo
              resumen: cargalos ahí como “Impuestos y cargos de la tarjeta”.
            </p>
          )}
          {parte.motivo === 'descuento' && (
            <p className="campo-ayuda">
              El resumen queda pagado. Tu saldo baja lo que pagaste de verdad; los gastos por categoría conservan el
              monto de cada compra.
            </p>
          )}
        </Bloque>
      )}
    </div>
  )
}

const parteInicial = (moneda, pendiente) =>
  pendiente > 0
    ? { modo: 'dolares', texto: montoATexto(pendiente), motivo: null, categoriaId: null, concepto: '' }
    : null

// Pagar un resumen de tarjeta (o una parte). Monto precargado con lo que falta;
// se puede cambiar por lo que dice el resumen real.
// `onListo(promesa)`: escritura optimista. `onRevisarCompras()`: ver las compras
// del resumen. `onYaPagado()`: solo en resúmenes vencidos.
export default function PagarResumen({ item, onListo, onRevisarCompras, onYaPagado }) {
  const { uid, categorias, mediosPago, perfil } = useDatos()
  const medios = mediosDisponibles(mediosPago, 'ingreso') // efectivo y cuentas: no se paga una tarjeta con otra
  const ultimo = perfil.ultimaCarga?.porTipo?.gasto?.medioPagoId
  const [hoyTexto] = useState(() => fechaAInput(new Date()))
  const [partes, setPartes] = useState(() => ({
    ARS: parteInicial('ARS', item.montos.ARS),
    USD: parteInicial('USD', item.montos.USD),
  }))
  const [medioPagoId, setMedioPagoId] = useState(() =>
    medios.some((m) => m.id === ultimo) ? ultimo : (medios.find((m) => m.tipo === 'cuenta')?.id ?? medios[0]?.id),
  )
  const [cuando, setCuando] = useState('hoy')
  const [fechaOtra, setFechaOtra] = useState(hoyTexto)
  const [error, setError] = useState('')

  const categoriasGasto = ordenarCategorias(categorias, 'gasto').filter((c) => !c.archivada)
  const otros = categorias.find((c) => c.tipo === 'gasto' && c.protegida)
  const { vencido } = item
  const revisando = Object.values(partes).some((p) => p?.motivo === 'revisar')

  function confirmar(e) {
    e.preventDefault()
    setError('')
    const pagos = []
    const gastos = []
    for (const moneda of ['ARS', 'USD']) {
      const parte = partes[moneda]
      if (!parte || parte.texto === '') continue
      const pagado = parsearMonto(parte.texto)
      if (Number.isNaN(pagado) || pagado < 0) return setError('Revisá los montos.')
      if (pagado === 0) continue
      const pendiente = item.montos[moneda]
      if (moneda === 'USD' && parte.modo === 'pesos') {
        pagos.push({ moneda: 'ARS', monto: pagado, cubreMoneda: 'USD', cubreMonto: pendiente })
        continue
      }
      const dif = diferenciaPago(pagado, pendiente)
      if (dif !== 0 && !parte.motivo) {
        return setError(
          dif > 0 ? 'Elegí qué fue lo que pagaste de más.' : 'Elegí qué pasó con lo que pagaste de menos.',
        )
      }
      if (dif > 0) {
        const categoriaId =
          parte.motivo === 'cargos' ? ID_CARGOS_TARJETA : parte.motivo === 'otros' ? otros?.id : parte.categoriaId
        if (!categoriaId) return setError('Elegí la categoría del gasto que no cargaste.')
        gastos.push({ monto: dif, moneda, categoriaId, concepto: parte.concepto?.trim() ?? '' })
      }
      pagos.push({
        moneda,
        monto: pagado,
        cubreMoneda: moneda,
        cubreMonto: montoCubierto(pagado, pendiente, parte.motivo),
      })
    }
    if (pagos.length === 0) return setError('Ingresá cuánto pagaste.')
    if (!medioPagoId) return setError('Elegí con qué lo pagaste.')
    try {
      const fecha = resolverFecha(cuando, fechaOtra)
      onListo(pagarResumen(uid, { item, partes: pagos, medioPagoId, fecha, gastos, categorias }))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="form-carga" onSubmit={confirmar} noValidate>
      {item.abierto && (
        <p className="aviso" role="status">
          Este resumen todavía no cerró: puede sumar compras hasta el {fechaCorta(item.periodo.cierre)}.
        </p>
      )}

      {['ARS', 'USD'].map(
        (moneda) =>
          partes[moneda] && (
            <Parte
              key={moneda}
              moneda={moneda}
              pendiente={item.montos[moneda]}
              parte={partes[moneda]}
              onCambiar={(p) => setPartes((prev) => ({ ...prev, [moneda]: p }))}
              categoriasGasto={categoriasGasto}
            />
          ),
      )}

      {revisando ? (
        <div className="aviso" role="status">
          <p>Revisá las compras del resumen y corregí o borrá la que sobra. Después volvé a pagar.</p>
          <button type="button" className="boton-secundario" onClick={onRevisarCompras}>
            Ver las compras del resumen
          </button>
        </div>
      ) : (
        <>
          <Bloque titulo="¿Con qué lo pagaste?">
            <div className="chips">
              {medios.map((m) => (
                <Chip key={m.id} activo={m.id === medioPagoId} onClick={() => setMedioPagoId(m.id)}>
                  {m.nombre}
                </Chip>
              ))}
            </div>
          </Bloque>

          <ElegirFecha
            titulo="Fecha de pago"
            cuando={cuando}
            onCuando={setCuando}
            fechaOtra={fechaOtra}
            onFechaOtra={setFechaOtra}
            maximo={hoyTexto}
          />

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="boton-primario">
            Confirmar pago
          </button>
        </>
      )}

      {vencido && onYaPagado && (
        <button type="button" className="boton-texto" onClick={onYaPagado}>
          Ya estaba pagado (lo pagué antes de usar la app)
        </button>
      )}
    </form>
  )
}
