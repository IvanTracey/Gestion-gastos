import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatos } from '../context/useDatos.js'
import { anteriorAlSaldo } from '../services/calculos.js'
import { montosDesde, textoFrecuencia } from '../services/fijos.js'
import {
  fechaAInput,
  fechaCorta,
  fechaSiEsValida,
  formatearEntradaMonto,
  formatearMoneda,
  montoATexto,
  parsearMonto,
  resolverFecha,
} from '../services/formato.js'
import { pagarFijo } from '../services/gastosService.js'
import { mediosDisponibles } from '../services/opciones.js'
import { describir, textosFecha } from '../services/presentacion.js'
import ElegirFecha from './ElegirFecha.jsx'
import PreguntaSaldo from './PreguntaSaldo.jsx'
import { Bloque, Chip, Interruptor } from './Opciones.jsx'
import { IconFijo } from './Icons.jsx'

// Pagar (o cobrar) un vencimiento de un fijo, desde la Agenda.
// El monto viene precargado con el de la ficha: en un aproximado, lo último que
// se pagó. Si es un monto fijo y se paga otro, pregunta "¿Actualizo el monto desde ahora?".
// `vencidos`: los otros vencidos del mismo fijo (para pagarlos juntos o
// descartarlos). `onPagado({ ids, listo, montosAntes, cantidad })`,
// `onOmitir(claves)` ("este mes no") y `onTerminar()` ("dejar de repetir").
export default function PagarFijo({ item, vencidos = [], onPagado, onOmitir, onTerminar }) {
  const { uid, categorias, mediosPago, perfil } = useDatos()
  const { fijo } = item
  const esIngreso = item.tipo === 'ingreso'
  const medios = mediosDisponibles(mediosPago, item.tipo)
  const ultimoMedio = perfil.ultimaCarga?.porTipo?.[item.tipo]?.medioPagoId

  const [hoyTexto] = useState(() => fechaAInput(new Date()))
  const [inicioDeHoy] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)))
  const [montoTexto, setMontoTexto] = useState(() => montoATexto(item.monto))
  const [cambio, setCambio] = useState(null) // ¿actualizo el monto desde ahora? null = sin responder
  const [medioPagoId, setMedioPagoId] = useState(() =>
    medios.some((m) => m.id === ultimoMedio) ? ultimoMedio : (medios[0]?.id ?? null),
  )
  const [cuando, setCuando] = useState('hoy')
  const [fechaOtra, setFechaOtra] = useState(hoyTexto)
  const [conOtros, setConOtros] = useState(false)
  const [terminando, setTerminando] = useState(false)
  // De antes de cargar el saldo: ¿ya estaba descontado? (ver PreguntaSaldo)
  const [yaEnSaldo, setYaEnSaldo] = useState(true)
  const [error, setError] = useState('')

  const otros = vencidos.filter((v) => v.id !== item.id)
  const medio = mediosPago.find((m) => m.id === medioPagoId)
  const { titulo } = describir(item, Object.fromEntries(categorias.map((c) => [c.id, c])), {})
  const monto = parsearMonto(montoTexto)
  // Vale para este pago y para los otros vencidos que se paguen juntos.
  const previo = (fecha) => anteriorAlSaldo(perfil.saldoDesde, item.moneda, fecha, medio)
  const estePrevio = previo(fechaSiEsValida(cuando, fechaOtra))
  const saldoPrevio = estePrevio ?? (conOtros ? otros.map((o) => previo(o.fechaVto)).find(Boolean) : null) ?? null
  const distinto = !fijo.aproximado && monto > 0 && monto !== item.monto
  const vencio = item.fechaVto < inicioDeHoy
  const plata = (n) => formatearMoneda(n, item.moneda)
  const totalOtros = otros.reduce((suma, o) => suma + o.monto, 0)
  const unaVez = fijo.frecuencia === 'semanal' ? 'Esta vez no' : 'Este mes no'
  // "Ninguno corresponde": los vencidos (este incluido, si ya venció).
  const descartables = vencio ? [item, ...otros] : otros

  function confirmar(e) {
    e.preventDefault()
    setError('')
    if (!(monto > 0)) return setError('Ingresá el monto.')
    if (distinto && cambio === null) return setError('Elegí si actualizo el monto desde ahora o fue solo esta vez.')
    if (!medio) return setError(esIngreso ? 'Elegí dónde entró la plata.' : 'Elegí con qué lo pagaste.')
    try {
      const fecha = resolverFecha(cuando, fechaOtra)
      // Aproximado: el próximo sugiere lo que se pagó ahora. Fijo: solo si cambió.
      const montos = fijo.aproximado || cambio ? montosDesde(fijo, item.fechaVto, monto) : null
      const { ids, listo } = pagarFijo(uid, item, {
        monto,
        fecha,
        medio,
        yaEnSaldo: Boolean(estePrevio) && yaEnSaldo,
        otros: conOtros ? otros.map((o) => ({ ...o, yaEnSaldo: Boolean(previo(o.fechaVto)) && yaEnSaldo })) : [],
        montos,
      })
      onPagado({ ids, listo, montosAntes: montos ? fijo.montos : null, cantidad: ids.length })
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="form-carga" onSubmit={confirmar} noValidate>
      <p className="texto-suave">
        <span className="marca-fijo">
          <IconFijo />
        </span>
        {titulo} · {textoFrecuencia(fijo)}
        <br />
        {vencio ? '! Venció' : esIngreso ? 'Lo esperás' : 'Vence'} el {fechaCorta(item.fechaVto)}
      </p>

      <label className="campo">
        <span>{esIngreso ? 'Monto cobrado' : 'Monto pagado'}</span>
        <input
          className="monto-input chico"
          inputMode="decimal"
          autoComplete="off"
          value={montoTexto}
          onChange={(e) => {
            setMontoTexto(formatearEntradaMonto(e.target.value, montoTexto))
            setCambio(null)
          }}
        />
        <span className="campo-ayuda">
          {fijo.aproximado
            ? `Es aproximado: poné lo que ${esIngreso ? 'cobraste' : 'pagaste'} de verdad. La próxima vez te sugerimos ese importe.`
            : `El monto de siempre. Si fue otro, corregilo. Moneda: ${item.moneda}.`}
        </span>
      </label>

      {distinto && (
        <Bloque titulo={`¿Actualizo el monto desde ahora? Antes era ${plata(item.monto)}.`}>
          <div className="chips">
            <Chip activo={cambio === true} onClick={() => setCambio(true)}>
              Sí, desde ahora
            </Chip>
            <Chip activo={cambio === false} onClick={() => setCambio(false)}>
              No, solo esta vez
            </Chip>
          </div>
          {cambio === true && <p className="campo-ayuda">Los próximos van a sugerir {plata(monto)}.</p>}
        </Bloque>
      )}

      <Bloque titulo={esIngreso ? '¿Dónde entró la plata?' : '¿Con qué lo pagaste?'}>
        <div className="chips">
          {medios.map((m) => (
            <Chip key={m.id} activo={m.id === medioPagoId} onClick={() => setMedioPagoId(m.id)}>
              {m.nombre}
              {m.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
            </Chip>
          ))}
        </div>
      </Bloque>

      <ElegirFecha
        titulo={textosFecha(item.tipo, medio).titulo}
        cuando={cuando}
        onCuando={setCuando}
        fechaOtra={fechaOtra}
        onFechaOtra={setFechaOtra}
        maximo={hoyTexto}
      />

      {/* Fijos sin pagar que se acumularon: se pagan juntos, con la fecha en que vencía cada uno. */}
      {otros.length > 0 && (
        <Interruptor
          activo={conOtros}
          onCambiar={setConOtros}
          texto={`${esIngreso ? 'Cobrar' : 'Pagar'} también ${otros.length === 1 ? 'el otro vencido' : `los otros ${otros.length} vencidos`}`}
          detalle={`${otros.map((o) => fechaCorta(o.fechaVto)).join(', ')}: ${plata(totalOtros)} en total, con el mismo medio y la fecha en que vencía cada uno.`}
        />
      )}

      <PreguntaSaldo desde={saldoPrevio} valor={yaEnSaldo} onCambiar={setYaEnSaldo} esIngreso={esIngreso} />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-primario">
        {esIngreso ? 'Confirmar cobro' : 'Confirmar pago'}
      </button>

      <button type="button" className="boton-secundario" onClick={() => onOmitir([item.clave])}>
        {unaVez}
      </button>
      {otros.length > 0 && (
        <button type="button" className="boton-texto" onClick={() => onOmitir(descartables.map((v) => v.clave))}>
          Ninguno de los {descartables.length} vencidos corresponde
        </button>
      )}

      <Link to={`/ajustes/fijos/${fijo.id}`} className="boton-texto centrado">
        Ver o editar este fijo
      </Link>

      {/* Dejar de repetir: dos pasos, como borrar. */}
      {!terminando ? (
        <button type="button" className="boton-texto peligro" onClick={() => setTerminando(true)}>
          Dejar de repetir desde este
        </button>
      ) : (
        <div className="detalle-confirmar" role="alert">
          <p>
            Este {esIngreso ? 'cobro' : 'pago'} (el del {fechaCorta(item.fechaVto)}) y los que siguen dejan de aparecer
            en la Agenda. Lo que ya {esIngreso ? 'cobraste' : 'pagaste'} queda como está.
          </p>
          <div className="grilla-2">
            <button type="button" className="boton-secundario" onClick={() => setTerminando(false)}>
              Cancelar
            </button>
            <button type="button" className="boton-peligro" onClick={onTerminar}>
              Sí, dejar de repetir
            </button>
          </div>
        </div>
      )}
    </form>
  )
}
