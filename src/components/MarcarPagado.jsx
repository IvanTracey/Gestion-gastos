import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { marcarPagado } from '../services/gastosService.js'
import {
  fechaAInput,
  fechaSiEsValida,
  formatearEntradaMonto,
  montoATexto,
  parsearMonto,
  resolverFecha,
} from '../services/formato.js'
import { anteriorAlSaldo } from '../services/calculos.js'
import { mediosDisponibles } from '../services/opciones.js'
import { describir, textosFecha } from '../services/presentacion.js'
import ElegirFecha from './ElegirFecha.jsx'
import PreguntaSaldo from './PreguntaSaldo.jsx'
import { Bloque, Chip } from './Opciones.jsx'
import ConfirmarBorrado from './ConfirmarBorrado.jsx'

// Confirmar el pago (o el cobro) de algo agendado: acá se elige cómo se pagó,
// porque recién ahora se sabe con certeza. Monto precargado con el estimado.
// `onListo(listo)` recibe la promesa de la escritura (escritura optimista).
export default function MarcarPagado({ mov, onListo, onEditar, onBorrar }) {
  const { uid, categorias, mediosPago, perfil } = useDatos()
  const esIngreso = mov.tipo === 'ingreso'
  const medios = mediosDisponibles(mediosPago, mov.tipo)
  const ultimoMedio = perfil.ultimaCarga?.porTipo?.[mov.tipo]?.medioPagoId

  const [hoyTexto] = useState(() => fechaAInput(new Date()))
  const [montoTexto, setMontoTexto] = useState(() => montoATexto(mov.monto))
  const [medioPagoId, setMedioPagoId] = useState(() =>
    medios.some((m) => m.id === ultimoMedio) ? ultimoMedio : (medios[0]?.id ?? null),
  )
  const [cuando, setCuando] = useState('hoy')
  const [fechaOtra, setFechaOtra] = useState(hoyTexto)
  // De antes de cargar el saldo: ¿ya estaba descontado? (ver PreguntaSaldo)
  const [yaEnSaldo, setYaEnSaldo] = useState(true)
  const [error, setError] = useState('')

  const medio = mediosPago.find((m) => m.id === medioPagoId)
  const saldoPrevio = anteriorAlSaldo(perfil.saldoDesde, mov.moneda, fechaSiEsValida(cuando, fechaOtra), medio)
  const fechaTextos = textosFecha(mov.tipo, medio)
  const { titulo } = describir(mov, Object.fromEntries(categorias.map((c) => [c.id, c])), {})

  function confirmar(e) {
    e.preventDefault()
    setError('')
    const monto = parsearMonto(montoTexto)
    if (!(monto > 0)) return setError('Ingresá el monto.')
    if (!medio) return setError(esIngreso ? 'Elegí dónde entró la plata.' : 'Elegí con qué lo pagaste.')
    try {
      const fecha = resolverFecha(cuando, fechaOtra)
      onListo(marcarPagado(uid, mov, { monto, fecha, medio, yaEnSaldo: Boolean(saldoPrevio) && yaEnSaldo }))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="form-carga" onSubmit={confirmar} noValidate>
      <p className="texto-suave">{titulo}</p>

      <label className="campo">
        <span>{esIngreso ? 'Monto cobrado' : 'Monto pagado'}</span>
        <input
          className="monto-input chico"
          inputMode="decimal"
          autoComplete="off"
          value={montoTexto}
          onChange={(e) => setMontoTexto(formatearEntradaMonto(e.target.value, montoTexto))}
        />
        <span className="campo-ayuda">Si cambió respecto de lo que agendaste, corregilo. Moneda: {mov.moneda}.</span>
      </label>

      <Bloque titulo={esIngreso ? '¿Dónde entró la plata?' : '¿Con qué lo pagaste?'}>
        <div className="chips">
          {medios.map((m) => (
            <Chip key={m.id} activo={m.id === medioPagoId} onClick={() => setMedioPagoId(m.id)}>
              {m.nombre}
              {m.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
            </Chip>
          ))}
        </div>
        {medios.length === 0 && (
          <p className="campo-ayuda">No tenés medios de pago. Agregá uno desde el formulario de carga (“+ Nuevo”).</p>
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
      <PreguntaSaldo desde={saldoPrevio} valor={yaEnSaldo} onCambiar={setYaEnSaldo} esIngreso={esIngreso} />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-primario">
        {esIngreso ? 'Confirmar cobro' : 'Confirmar pago'}
      </button>
      {/* Si lo agendado tenía algún dato mal (monto estimado, fecha, categoría), se corrige acá. */}
      {onEditar && (
        <button type="button" className="boton-texto" onClick={onEditar}>
          Editar lo agendado
        </button>
      )}
      {/* Borrar lo agendado también desde la Agenda (no solo desde Movimientos). */}
      {onBorrar && (
        <ConfirmarBorrado texto={esIngreso ? 'Borrar este cobro' : 'Borrar este pago'} onBorrar={onBorrar} />
      )}
    </form>
  )
}
