import { NavLink } from 'react-router-dom'
import { IconAjustes, IconAgenda, IconInicio, IconMas, IconMovimientos } from './Icons.jsx'

// Barra de navegación inferior: el patrón estándar de las apps de celular,
// porque queda al alcance del pulgar.
// NavLink es como un <a>, pero sabe si su ruta está activa y le agrega la
// clase "active" para resaltarla.
// `alertaAgenda`: un punto naranja en "Agenda" cuando a alguna tarjeta le
// faltan las fechas del resumen (no depende solo del color: lleva texto para lectores).
export default function BottomNav({ onAgregar, alertaAgenda = false }) {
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

      <NavLink to="/agenda" className="nav-item">
        <span className="nav-icono">
          <IconAgenda />
          {alertaAgenda && <span className="nav-punto" aria-hidden="true" />}
        </span>
        <span>Agenda</span>
        {alertaAgenda && <span className="solo-lectores">: faltan fechas de una tarjeta</span>}
      </NavLink>
      <NavLink to="/ajustes" className="nav-item">
        <IconAjustes />
        <span>Ajustes</span>
      </NavLink>
    </nav>
  )
}
