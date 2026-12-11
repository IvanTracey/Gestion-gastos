import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import EditarMedioPago from '../components/EditarMedioPago.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { faltanFechas, mediosDisponibles, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'

// Detalle de cada medio en la lista: en las tarjetas, sus fechas (o que faltan).
function detalle(medio) {
  if (medio.tipo !== 'credito') return NOMBRES_TIPO_MEDIO[medio.tipo]
  if (faltanFechas(medio)) return null // se muestra aparte, como alerta
  return `Crédito · cierra el ${medio.diaCierre} · vence el ${medio.diaVencimiento}`
}

// Ajustes → Medios de pago. Por ahora: ver y editar (nombre y fechas de las
// tarjetas). Archivar y borrar los que nunca se usaron llega en el próximo paso.
export default function MediosPago() {
  const { mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  const [elegido, setElegido] = useState(null)
  const cerrar = useCallback(() => setElegido(null), [])

  // mediosDisponibles con 'gasto' devuelve todos los activos, ordenados por tipo.
  const medios = mediosDisponibles(mediosPago, 'gasto')

  function alGuardar(listo) {
    setElegido(null)
    mostrarAviso({ mensaje: 'Cambios guardados' })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Medios de pago</h1>
        </div>
      </header>

      {medios.length === 0 ? (
        <p className="texto-suave">Todavía no tenés medios de pago. Agregalos desde el formulario de carga con “+ Nuevo”.</p>
      ) : (
        <ul className="lista">
          {medios.map((m) => (
            <li key={m.id}>
              <button type="button" className="fila-mov" onClick={() => setElegido(m)}>
                <span className="fila-mov-textos">
                  <span className="fila-mov-titulo">{m.nombre}</span>
                  {detalle(m) && <span className="fila-mov-detalle">{detalle(m)}</span>}
                  {faltanFechas(m) && <span className="etiqueta-pendiente">Crédito · faltan cierre y vencimiento</span>}
                </span>
                <span className="texto-suave" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <BottomSheet abierto={Boolean(elegido)} onCerrar={cerrar} titulo="Editar medio de pago">
        {elegido && <EditarMedioPago medio={elegido} onGuardado={alGuardar} />}
      </BottomSheet>
    </section>
  )
}
