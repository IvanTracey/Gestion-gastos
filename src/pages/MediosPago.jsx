import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import EditarMedioPago from '../components/EditarMedioPago.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { reactivarMedioPago } from '../services/gastosService.js'
import { useDatos } from '../context/useDatos.js'
import { mediosDisponibles, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import { faltanFechasTarjeta } from '../services/tarjetas.js'

// Detalle de cada medio en la lista. Las fechas de las tarjetas están en
// Agenda → Tarjetas; acá solo se avisa si faltan.
function detalle(medio, periodos) {
  if (medio.tipo === 'credito' && faltanFechasTarjeta(medio, periodos)) return null // se muestra como alerta
  return NOMBRES_TIPO_MEDIO[medio.tipo]
}

// Ajustes → Medios de pago: ver, editar el nombre y
// quitar (se borra si nunca se usó; si se usó, se archiva). Los archivados se
// pueden reactivar.
export default function MediosPago() {
  const { uid, mediosPago, periodos } = useDatos()
  const [verArchivados, setVerArchivados] = useState(false)
  const { mostrarAviso } = useAvisos()
  const [elegido, setElegido] = useState(null)
  const cerrar = useCallback(() => setElegido(null), [])

  // mediosDisponibles con 'gasto' devuelve todos los activos, ordenados por tipo.
  const medios = mediosDisponibles(mediosPago, 'gasto')

  const archivados = mediosPago.filter((m) => m.archivado)

  function avisar(mensaje, listo) {
    setElegido(null)
    mostrarAviso({ mensaje })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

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
        <p className="texto-suave">
          Todavía no tenés medios de pago. Agregalos desde el formulario de carga con “+ Nuevo”.
        </p>
      ) : (
        <ul className="lista">
          {medios.map((m) => (
            <li key={m.id}>
              <button type="button" className="fila-mov" onClick={() => setElegido(m)}>
                <span className="fila-mov-textos">
                  <span className="fila-mov-titulo">{m.nombre}</span>
                  {detalle(m, periodos) && <span className="fila-mov-detalle">{detalle(m, periodos)}</span>}
                  {m.tipo === 'credito' && faltanFechasTarjeta(m, periodos) && (
                    <span className="etiqueta-pendiente">! Crédito · faltan las fechas del resumen</span>
                  )}
                </span>
                <span className="texto-suave" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {archivados.length > 0 && (
        <>
          <button
            type="button"
            className="boton-texto seccion-plegable"
            aria-expanded={verArchivados}
            onClick={() => setVerArchivados((v) => !v)}
          >
            Archivados ({archivados.length}) {verArchivados ? '▴' : '▾'}
          </button>
          {verArchivados && (
            <ul className="lista">
              {archivados.map((m) => (
                <li key={m.id} className="fila-archivada">
                  <span className="fila-mov-textos">
                    <span className="fila-mov-titulo">{m.nombre}</span>
                    <span className="fila-mov-detalle">{NOMBRES_TIPO_MEDIO[m.tipo]}</span>
                  </span>
                  <button
                    type="button"
                    className="boton-texto"
                    onClick={() => avisar('Medio de pago reactivado', reactivarMedioPago(uid, m.id))}
                  >
                    Reactivar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <BottomSheet abierto={Boolean(elegido)} onCerrar={cerrar} titulo="Editar medio de pago">
        {elegido && <EditarMedioPago medio={elegido} onGuardado={alGuardar} onQuitado={avisar} />}
      </BottomSheet>
    </section>
  )
}
