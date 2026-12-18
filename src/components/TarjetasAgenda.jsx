import { estadoTarjeta } from '../services/tarjetas.js'
import HistorialTarjeta from './HistorialTarjeta.jsx'
import CuotasQueVienen from './CuotasQueVienen.jsx'
import FijosDeTarjeta from './FijosDeTarjeta.jsx'
import { fechaCorta } from '../services/formato.js'
import { totalPesosDolares } from '../services/presentacion.js'

// Una fila de período: se toca para ver sus compras, corregir las fechas o pagarlo.
// `pendiente`: el resumen que falta pagar (null si no falta nada).
function FilaPeriodo({ titulo, datos, pendiente, onTocar }) {
  const { periodo } = datos
  const tieneCompras = datos.ARS > 0 || datos.USD > 0
  const parcial = pendiente && (pendiente.cubierto.ARS > 0 || pendiente.cubierto.USD > 0)
  return (
    <button type="button" className="fila-periodo" onClick={() => onTocar(periodo, datos)}>
      <span className="fila-periodo-textos">
        <span className="fila-periodo-titulo">{titulo}</span>
        <span className="texto-suave chico">
          Cierra {fechaCorta(periodo.cierre)} · vence {fechaCorta(periodo.vto)}
        </span>
        {tieneCompras && !pendiente && <span className="etiqueta-pagado">✓ Pagado</span>}
        {parcial && <span className="etiqueta-pendiente">Falta {totalPesosDolares(pendiente.montos)}</span>}
        {pendiente?.confirmacion === 'falta' && <span className="etiqueta-pendiente">Falta confirmar el total</span>}
        {pendiente?.confirmacion === 'cambio' && (
          <span className="etiqueta-pendiente">! Cambió desde que lo confirmaste</span>
        )}
        {pendiente?.confirmacion === 'ok' && <span className="etiqueta-pagado">✓ Confirmado</span>}
      </span>
      <span className="fila-periodo-monto">{totalPesosDolares(datos)} ›</span>
    </button>
  )
}

// Agenda → Tarjetas: una card por tarjeta de crédito activa.
// - Sin fechas: aviso naranja con "!" y "Cargar fechas".
// - Con fechas: el resumen que ya cerró y todavía no vence (si hay) y el período actual.
// - Abajo, los resúmenes anteriores (con "!" si alguno vencido falta pagar).
export default function TarjetasAgenda({
  tarjetas,
  periodos,
  movimientos,
  hoy,
  resumenes = [],
  onCargarFechas,
  onVerPeriodo,
}) {
  const pendienteDe = (periodo) => resumenes.find((r) => r.periodo.clave === periodo.clave) ?? null
  // Algún resumen de esta tarjeta ya venció y falta pagarlo: "!" en "Ver resúmenes anteriores".
  const adeuda = (medio) => resumenes.some((r) => r.medio.id === medio.id && r.vencido)
  if (tarjetas.length === 0) {
    return (
      <p className="texto-suave">
        No tenés tarjetas de crédito. Si usás una, agregala al cargar un gasto (en “Medio de pago” → “+ Nuevo”).
      </p>
    )
  }
  return (
    <div className="tarjetas">
      {tarjetas.map((medio) => {
        const estado = estadoTarjeta(medio, periodos, movimientos ?? [], hoy)
        if (estado.sinFechas) {
          return (
            <div key={medio.id} className="tarjeta-dato tarjeta-credito sin-fechas">
              <span className="tarjeta-credito-nombre">{medio.nombre}</span>
              <span className="alerta-texto">! Faltan las fechas del resumen</span>
              <span className="texto-suave chico">Cargalas para ver cuánto suma cada resumen y cuándo vence.</span>
              <button type="button" className="boton-secundario" onClick={() => onCargarFechas(medio)}>
                Cargar fechas
              </button>
            </div>
          )
        }
        return (
          <div key={medio.id} className="tarjeta-dato tarjeta-credito">
            <span className="tarjeta-credito-nombre">{medio.nombre}</span>
            {estado.cerrado && (
              <FilaPeriodo
                titulo="Resumen cerrado"
                datos={estado.cerrado}
                pendiente={pendienteDe(estado.cerrado.periodo)}
                onTocar={(p, d) => onVerPeriodo(medio, p, d)}
              />
            )}
            {estado.actual && (
              <FilaPeriodo
                titulo="Período actual"
                datos={estado.actual}
                pendiente={pendienteDe(estado.actual.periodo)}
                onTocar={(p, d) => onVerPeriodo(medio, p, d)}
              />
            )}
            <FijosDeTarjeta medio={medio} hoy={hoy} />
            <CuotasQueVienen medio={medio} periodos={periodos} hoy={hoy} />
            <HistorialTarjeta
              medio={medio}
              periodos={periodos}
              hoy={hoy}
              adeuda={adeuda(medio)}
              onVer={(periodo, datos, pendiente) => onVerPeriodo(medio, periodo, datos, pendiente)}
            />
          </div>
        )
      })}
    </div>
  )
}
