import { NavLink } from 'react-router-dom'
import { IconAjustes, IconAPagar, IconInicio, IconMas, IconMovimientos } from './Icons.jsx'

// Barra de navegación inferior: el patrón estándar de las apps de celular,
// porque queda al alcance del pulgar.
// NavLink es como un <a>, pero sabe si su ruta está activa y le agrega la
// clase "active" para resaltarla.
export default function BottomNav({ onAgregar }) {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      <NavLink to="/" end className="nav-item">
        <IconInicio />
        <span>Inicio</span>
      </NavLink>
      <NavLink to="/movimientos" className="nav-item">
        <IconMovimientos />
        <span>Movimientos</span>
      </NavLink>

      {/* El "+" no es una pantalla: abre el panel de carga encima de la actual */}
      <button type="button" className="nav-agregar" onClick={onAgregar} aria-label="Cargar movimiento">
        <IconMas />
      </button>

      <NavLink to="/a-pagar" className="nav-item">
        <IconAPagar />
        <span>A pagar</span>
      </NavLink>
      <NavLink to="/ajustes" className="nav-item">
        <IconAjustes />
        <span>Ajustes</span>
      </NavLink>
    </nav>
  )
}
