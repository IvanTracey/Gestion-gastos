import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

// Envuelve las pantallas que necesitan sesión. Si no hay nadie logueado,
// manda al login y recuerda a dónde quería ir, para volver ahí después.
// Ojo: esto es solo comodidad visual. La seguridad real de los datos la
// ponen las reglas de Firestore, que corren en el servidor.
export default function RutaProtegida() {
  const { usuario, cargando } = useAuth()
  const ubicacion = useLocation()

  if (cargando) {
    return (
      <div className="pantalla-carga" role="status">
        Cargando…
      </div>
    )
  }

  if (!usuario) {
    return <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname }} />
  }

  return <Outlet />
}
