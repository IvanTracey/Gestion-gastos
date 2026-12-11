import { Bloque, Chip } from './Opciones.jsx'

// Hoy | Ayer | Otra. "Otra" abre un calendario que no deja elegir días
// posteriores a `maximo` (hoy, en formato "2026-12-11").
// El texto del título depende de qué se carga (ver textosFecha en presentacion.js).
export default function ElegirFecha({ titulo, ayuda, cuando, onCuando, fechaOtra, onFechaOtra, maximo }) {
  return (
    <Bloque titulo={titulo} nota={ayuda}>
      <div className="chips">
        <Chip activo={cuando === 'hoy'} onClick={() => onCuando('hoy')}>
          Hoy
        </Chip>
        <Chip activo={cuando === 'ayer'} onClick={() => onCuando('ayer')}>
          Ayer
        </Chip>
        <Chip activo={cuando === 'otra'} onClick={() => onCuando('otra')}>
          Otra
        </Chip>
      </div>
      {cuando === 'otra' && (
        <input
          type="date"
          className="input-fecha"
          aria-label={titulo}
          max={maximo}
          value={fechaOtra}
          onChange={(e) => onFechaOtra(e.target.value)}
        />
      )}
    </Bloque>
  )
}
