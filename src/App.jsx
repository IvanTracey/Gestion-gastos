import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import RutaProtegida from './components/RutaProtegida.jsx'
import SoloInvitados from './components/SoloInvitados.jsx'
import { DatosProvider } from './context/DatosProvider.jsx'
import Ajustes from './pages/Ajustes.jsx'
import APagar from './pages/APagar.jsx'
import Ingresar from './pages/Ingresar.jsx'
import MediosPago from './pages/MediosPago.jsx'
import Inicio from './pages/Inicio.jsx'
import Movimientos from './pages/Movimientos.jsx'
import RecuperarContrasena from './pages/RecuperarContrasena.jsx'
import Registro from './pages/Registro.jsx'

// Mapa de rutas. Hay dos grupos:
// - Sin sesión (SoloInvitados): login, registro y recuperar contraseña.
// - Con sesión (RutaProtegida): la app, dentro del Layout con la barra inferior.
//   DatosProvider carga categorías y medios de pago para todas esas pantallas.
export default function App() {
  return (
    <Routes>
      <Route element={<SoloInvitados />}>
        <Route path="/ingresar" element={<Ingresar />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="/recuperar" element={<RecuperarContrasena />} />
      </Route>

      <Route element={<RutaProtegida />}>
        <Route
          element={
            <DatosProvider>
              <Layout />
            </DatosProvider>
          }
        >
          <Route path="/" element={<Inicio />} />
          <Route path="/movimientos" element={<Movimientos />} />
          <Route path="/a-pagar" element={<APagar />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="/ajustes/medios" element={<MediosPago />} />
        </Route>
      </Route>

      {/* Cualquier dirección desconocida vuelve al inicio */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
