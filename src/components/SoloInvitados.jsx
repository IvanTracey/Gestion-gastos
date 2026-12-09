import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { firebaseConfigurado } from '../firebase/config.js'

// Lo opuesto a RutaProtegida: el login y el registro solo tienen sentido sin
// sesión. Apenas hay sesión (porque ya estabas logueado o porque recién
// ingresaste), te manda a la pantalla que querías ver o al inicio.
// Es el ÚNICO lugar que redirige después del login: si el formulario también
// navegara, las dos redirecciones competirían y ganaría la equivocada.
export default function SoloInvitados() {
  const { usuario, cargando } = useAuth()
  const ubicacion = useLocation()

  if (cargando) return null
  if (usuario) return <Navigate to={ubicacion.state?.desde ?? '/'} replace />

  return (
    <main className="auth">
      <div className="auth-marca">
        <img src="/icons/icon-192.png" alt="" width="56" height="56" />
        <span>Gestión de gastos</span>
      </div>
      {!firebaseConfigurado && (
        <p className="aviso" role="status">
          Falta configurar Firebase: copiá .env.example como .env y completalo.
        </p>
      )}
      <Outlet />
    </main>
  )
}
