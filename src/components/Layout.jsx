import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav.jsx'
import BottomSheet from './BottomSheet.jsx'
import { firebaseConfigurado } from '../firebase/config.js'

// Estructura común a todas las pantallas.
// <Outlet /> es el "hueco" donde React Router dibuja la pantalla activa.
export default function Layout() {
  const [cargaAbierta, setCargaAbierta] = useState(false)

  // useCallback mantiene la misma función entre renders, así el efecto de
  // BottomSheet no se vuelve a ejecutar sin necesidad.
  const cerrarCarga = useCallback(() => setCargaAbierta(false), [])

  return (
    <div className="app">
      <main className="contenido">
        {!firebaseConfigurado && (
          <p className="aviso" role="status">
            Falta configurar Firebase: copiá .env.example como .env y completalo.
          </p>
        )}
        <Outlet />
      </main>

      <BottomNav onAgregar={() => setCargaAbierta(true)} />

      <BottomSheet abierto={cargaAbierta} onCerrar={cerrarCarga} titulo="Nuevo movimiento">
        <p className="texto-suave">Acá va el formulario de carga rápida (próximo paso).</p>
      </BottomSheet>
    </div>
  )
}
