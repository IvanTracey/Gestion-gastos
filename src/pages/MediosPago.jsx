import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import CrearMedioPago from '../components/CrearMedioPago.jsx'
import EditarMedioPago from '../components/EditarMedioPago.jsx'
import { Chip } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { crearMedioPago, reactivarMedioPago } from '../services/gastosService.js'
import { useDatos } from '../context/useDatos.js'
import { buscarPorNombre, mediosDisponibles, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import { MEDIOS_INICIALES } from '../services/sugeridos.js'
import { faltanFechasTarjeta } from '../services/tarjetas.js'

// Detalle de cada medio en la lista. Las fechas de las tarjetas están en
// Agenda → Tarjetas; acá solo se avisa si faltan.
function detalle(medio, periodos) {
  if (medio.tipo === 'credito' && faltanFechasTarjeta(medio, periodos)) return null // se muestra como alerta
  return NOMBRES_TIPO_MEDIO[medio.tipo]
}

// Ajustes → Medios de pago: ver, agregar (uno propio o un sugerido), editar el nombre y
// quitar (se borra si nunca se usó; si se usó, se archiva). Los archivados se
// pueden reactivar.
export default function MediosPago() {
  const { uid, mediosPago, periodos } = useDatos()
  const [verArchivados, setVerArchivados] = useState(false)
  const { mostrarAviso } = useAvisos()
  const [elegido, setElegido] = useState(null)
  const [creando, setCreando] = useState(false)
  const cerrar = useCallback(() => setElegido(null), [])

  // mediosDisponibles con 'gasto' devuelve todos los activos, ordenados por tipo.
  const medios = mediosDisponibles(mediosPago, 'gasto')

  const archivados = mediosPago.filter((m) => m.archivado)

  // El mismo nombre con otro tipo es otro medio (Mercado Pago cuenta y crédito).
  const parecido = ({ nombre, tipo }) => buscarPorNombre(mediosPago, nombre, (m) => m.tipo === tipo)
  const sugeridos = MEDIOS_INICIALES.map((s) => s.datos).filter((s) => !parecido(s))

  // Si tira un error (nombre vacío o repetido), lo muestra CrearMedioPago.
  function agregar(datos) {
    const existente = parecido(datos)
    if (existente && !existente.archivado) throw new Error(`Ya tenés "${existente.nombre}"`)
    if (existente) {
      avisar(`"${existente.nombre}" estaba archivado: lo reactivamos`, reactivarMedioPago(uid, existente.id))
    } else {
      avisar(`"${datos.nombre.trim()}" agregado`, crearMedioPago(uid, datos).listo)
    }
    setCreando(false)
  }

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
        <p className="texto-suave">Todavía no tenés medios de pago.</p>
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

      {creando ? (
        <CrearMedioPago permitirCredito onCrear={agregar} onCancelar={() => setCreando(false)} />
      ) : (
        <div className="agregar-medios">
          <div className="chips">
            <Chip className="chip-nueva" onClick={() => setCreando(true)}>
              + Nuevo medio de pago
            </Chip>
          </div>
          {sugeridos.length > 0 && (
            <>
              <p className="campo-ayuda">O tocá uno para agregarlo (después le podés cambiar el nombre):</p>
              <div className="chips">
                {sugeridos.map((s) => (
                  <Chip key={s.nombre} onClick={() => agregar(s)}>
                    + {s.nombre}
                    {s.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>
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
