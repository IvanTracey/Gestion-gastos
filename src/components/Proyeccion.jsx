// Proyección de la Agenda: "Fin de {mes}: te quedaría $ X ▾".
// Separada de Agenda.jsx para que la pantalla sea más fácil de leer.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { pendientesPorMes, proyeccionMesSiguiente } from '../services/calculos.js'
import { formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'

const plataDe = (monto, moneda) => formatearMoneda(monto, moneda)

// Primera palabra de "Diciembre 2026".
const soloMes = (fecha) => nombreMes(fecha).split(' ')[0]

// "Cómo llegás a fin de {mes que viene}": hoy tenés − pagos + cobros agendados
// hasta entonces (lo vencido incluido). Si no hay cobros agendados para el mes
// que viene, lo avisa: casi nadie agenda el sueldo y la cuenta quedaría corta.
// `sinSaldo`: cuenta nueva que todavía no lo cargó.
export default function Proyeccion({ saldos, sinSaldo = false, problema, pendientes, hoy }) {
  const [abierta, setAbierta] = useState(false)
  const siguiente = soloMes(sumarMeses(inicioDeMes(hoy), 1))
  const monedas = ['ARS', 'USD'].filter(
    (m) => m === 'ARS' || pendientes.some((p) => p.moneda === 'USD') || (saldos?.USD ?? 0) !== 0,
  )
  const datos = monedas.map((moneda) => {
    const porMes = pendientesPorMes(pendientes, moneda, hoy)
    return { moneda, porMes, cuenta: saldos ? proyeccionMesSiguiente(saldos[moneda], porMes) : null }
  })
  if (
    datos.every(
      (d) =>
        d.porMes.aPagar.vencido + d.porMes.aPagar.actual + d.porMes.aPagar.siguiente === 0 &&
        d.porMes.aCobrar.vencido + d.porMes.aCobrar.actual + d.porMes.aCobrar.siguiente === 0,
    )
  )
    return null
  const sinCobros = datos.every((d) => d.porMes.aCobrar.siguiente === 0)

  // Resumen en una línea (pesos); al tocarla se despliega la cuenta completa.
  const principal = datos[0]
  const resumen =
    saldos === null
      ? sinSaldo
        ? 'falta tu saldo'
        : problema
          ? 'sin conexión'
          : 'calculando…'
      : `te quedaría ${plataDe(principal.cuenta.resultado, principal.moneda)}`

  return (
    <div className="tarjeta-dato proyeccion">
      <button type="button" className="proyeccion-linea" aria-expanded={abierta} onClick={() => setAbierta((a) => !a)}>
        <span>
          Fin de {siguiente.toLowerCase()}:{' '}
          <strong className={principal.cuenta && principal.cuenta.resultado < 0 ? 'negativo' : ''}>{resumen}</strong>
          {sinCobros && saldos !== null && <span className="alerta-texto"> !</span>}
        </span>
        <span className="texto-suave" aria-hidden="true">
          {abierta ? '▴' : '▾'}
        </span>
      </button>
      {abierta && (
        <>
          {saldos === null ? (
            <p className="texto-suave chico">
              {sinSaldo ? (
                <Link to="/ajustes/saldo">Cargá cuánta plata tenés hoy para verlo ›</Link>
              ) : problema ? (
                'Sin conexión: esta cuenta necesita tu saldo del servidor.'
              ) : (
                'Calculando…'
              )}
            </p>
          ) : (
            datos.map(({ moneda, porMes, cuenta }) => (
              <dl key={moneda} className="cuenta">
                {monedas.length > 1 && <dt className="cuenta-moneda">{moneda === 'USD' ? 'Dólares' : 'Pesos'}</dt>}
                <div>
                  <dt>Hoy tenés</dt>
                  <dd>{plataDe(saldos[moneda], moneda)}</dd>
                </div>
                <div>
                  <dt>
                    − Pagos hasta {siguiente.toLowerCase()}
                    {porMes.aPagar.vencido > 0 && ' (con lo vencido)'}
                  </dt>
                  <dd>{plataDe(cuenta.pagos, moneda)}</dd>
                </div>
                <div>
                  <dt>+ Cobros hasta {siguiente.toLowerCase()}</dt>
                  <dd>{plataDe(cuenta.cobros, moneda)}</dd>
                </div>
                <div className="cuenta-total">
                  <dt>= Te quedaría</dt>
                  <dd className={cuenta.resultado < 0 ? 'negativo' : 'positivo'}>
                    {plataDe(cuenta.resultado, moneda)}
                  </dd>
                </div>
              </dl>
            ))
          )}
          {sinCobros && (
            <p className="campo-ayuda">
              ! No tenés cobros agendados en {siguiente.toLowerCase()}. Si cobrás un sueldo, agendalo para que esta
              cuenta sea real.
            </p>
          )}
        </>
      )}
    </div>
  )
}
