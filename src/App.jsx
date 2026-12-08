import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Inicio from './pages/Inicio.jsx'
import Movimientos from './pages/Movimientos.jsx'
import APagar from './pages/APagar.jsx'
import Ajustes from './pages/Ajustes.jsx'

// Mapa de rutas: qué pantalla se muestra según la dirección.
// Todas comparten el Layout (encabezado + barra inferior + botón "+").
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Inicio />} />
        <Route path="/movimientos" element={<Movimientos />} />
        <Route path="/a-pagar" element={<APagar />} />
        <Route path="/ajustes" element={<Ajustes />} />
        {/* Cualquier dirección desconocida vuelve al inicio */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
