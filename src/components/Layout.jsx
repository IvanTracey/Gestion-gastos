import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav.jsx'
import BottomSheet from './BottomSheet.jsx'
import FormularioMovimiento from './FormularioMovimiento.jsx'
import Toast from './Toast.jsx'
import { useDatos } from '../context/useDatos.js'
import { firebaseConfigurado } from '../firebase/config.js'
import { deshacerMovimiento } from '../services/gastosService.js'

const TEXTO_GUARDADO = { gasto: 'Gasto guardado', ingreso: 'Ingreso guardado', pendiente: 'Pendiente guardado' }

// Estructura común a todas las pantallas.
// <Outlet /> es el "hueco" donde React Router dibuja la pantalla activa.
export default function Layout() {
  const { uid, cargando, error, reintentar } = useDatos()
  const [cargaAbierta, setCargaAbierta] = useState(false)
  const [aviso, setAviso] = useState(null)

  // useCallback mantiene la misma función entre renders, así los efectos de
  // BottomSheet y Toast no se vuelven a ejecutar sin necesidad.
  const cerrarCarga = useCallback(() => setCargaAbierta(false), [])
  const cerrarAviso = useCallback(() => setAviso(null), [])

  // El formulario ya guardó en el celular: cerramos el panel y ofrecemos deshacer.
  function alGuardar({ id, tipo, estado, categoriaId, listo }) {
    setCargaAbierta(false)
    setAviso({
      mensaje: TEXTO_GUARDADO[estado === 'pendiente' ? 'pendiente' : tipo],
      accion: {
        texto: 'Deshacer',
        alTocar: () => {
          deshacerMovimiento(uid, id, categoriaId).catch((e) =>
            setAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true }),
          )
          setAviso({ mensaje: 'Listo, no se guardó.' })
        },
      },
    })
    // Si el servidor lo rechaza (raro: las reglas validan lo mismo que la app), avisamos.
    listo.catch((e) => setAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  return (
    <div className="app">
      <main className="contenido">
        {!firebaseConfigurado && (
          <p className="aviso" role="status">
            Falta configurar Firebase: copiá .env.example como .env y completalo.
          </p>
        )}
        {error && (
          <p className="aviso" role="alert">
            {error}
          </p>
        )}
        <Outlet />
      </main>

      <BottomNav onAgregar={() => setCargaAbierta(true)} />

      <BottomSheet abierto={cargaAbierta} onCerrar={cerrarCarga} titulo="Nuevo movimiento">
        {/* Si la carga falló, lo decimos acá: si no, el panel quedaría en "Cargando…" para siempre. */}
        {error ? (
          <div className="sheet-error" role="alert">
            <p className="error">{error}</p>
            <button type="button" className="boton-secundario" onClick={reintentar}>
              Reintentar
            </button>
          </div>
        ) : cargando ? (
          <p className="texto-suave">Cargando tus categorías…</p>
        ) : (
          <FormularioMovimiento onGuardado={alGuardar} />
        )}
      </BottomSheet>

      <Toast aviso={aviso} onCerrar={cerrarAviso} />
    </div>
  )
}
