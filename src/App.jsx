import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import RutaProtegida from './components/RutaProtegida.jsx'
import SoloInvitados from './components/SoloInvitados.jsx'
import { DatosProvider } from './context/DatosProvider.jsx'
import Agenda from './pages/Agenda.jsx'
import Ayuda from './pages/Ayuda.jsx'
import AjustarSaldo from './pages/AjustarSaldo.jsx'
import DescargarDatos from './pages/DescargarDatos.jsx'
import Ajustes from './pages/Ajustes.jsx'
import EmpezarFijos from './pages/EmpezarFijos.jsx'
import EmpezarTarjetas from './pages/EmpezarTarjetas.jsx'
import EliminarCuenta from './pages/EliminarCuenta.jsx'
import Categorias from './pages/Categorias.jsx'
import Ingresar from './pages/Ingresar.jsx'
import MediosPago from './pages/MediosPago.jsx'
import FijoDetalle from './pages/FijoDetalle.jsx'
import Fijos from './pages/Fijos.jsx'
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
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/ajustes" element={<Ajustes />} />
          <Route path="/ajustes/categorias" element={<Categorias />} />
          <Route path="/ajustes/medios" element={<MediosPago />} />
          <Route path="/ajustes/fijos" element={<Fijos />} />
          <Route path="/ajustes/fijos/:id" element={<FijoDetalle />} />
          <Route path="/empezar/tarjetas" element={<EmpezarTarjetas />} />
          <Route path="/empezar/fijos" element={<EmpezarFijos />} />
          <Route path="/ajustes/ayuda" element={<Ayuda />} />
          <Route path="/ajustes/saldo" element={<AjustarSaldo />} />
          <Route path="/ajustes/descargar" element={<DescargarDatos />} />
          <Route path="/ajustes/eliminar-cuenta" element={<EliminarCuenta />} />
        </Route>
      </Route>

      {/* Cualquier dirección desconocida vuelve al inicio */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
