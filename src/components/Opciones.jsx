// Piezas chicas reutilizables del formulario.

// Botón-opción ("chip"). aria-pressed le dice al lector de pantalla si está elegido.
export function Chip({ activo = false, onClick, color, children, className = '' }) {
  return (
    <button
      type="button"
      className={`chip ${activo ? 'activo' : ''} ${className}`}
      aria-pressed={activo}
      onClick={onClick}
      style={color ? { '--chip-color': color } : undefined}
    >
      {color && <span className="chip-punto" aria-hidden="true" />}
      {children}
    </button>
  )
}

// Control segmentado: varias opciones excluyentes en una sola fila (Gasto | Ingreso).
export function Segmentado({ opciones, valor, onCambiar, etiqueta, className = '' }) {
  return (
    <div className={`selector-moneda ${className}`} role="group" aria-label={etiqueta}>
      {opciones.map((op) => (
        <button
          key={op.valor}
          type="button"
          className={valor === op.valor ? 'activo' : ''}
          aria-pressed={valor === op.valor}
          onClick={() => onCambiar(op.valor)}
        >
          {op.texto}
        </button>
      ))}
    </div>
  )
}

// Título de cada bloque del formulario.
export function Bloque({ titulo, children, nota }) {
  return (
    <fieldset className="bloque">
      <legend className="bloque-titulo">{titulo}</legend>
      {children}
      {nota && (
        <p className="campo-ayuda" role="status">
          {nota}
        </p>
      )}
    </fieldset>
  )
}

// Interruptor de sí/no (role="switch"): más cómodo que un checkbox en el celular.
export function Interruptor({ activo, onCambiar, texto, detalle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      className="interruptor"
      onClick={() => onCambiar(!activo)}
    >
      <span className="interruptor-textos">
        <span>{texto}</span>
        {detalle && <span className="campo-ayuda">{detalle}</span>}
      </span>
      <span className={`interruptor-pista ${activo ? 'activo' : ''}`} aria-hidden="true">
        <span className="interruptor-bolita" />
      </span>
    </button>
  )
}

// Botón "i" de información. Abre o cierra una explicación dentro de la misma card.
export function BotonInfo({ abierto, onCambiar, etiqueta }) {
  return (
    <button
      type="button"
      className={`boton-info ${abierto ? 'activo' : ''}`}
      aria-expanded={abierto}
      aria-label={abierto ? `Ocultar: ${etiqueta}` : etiqueta}
      onClick={() => onCambiar(!abierto)}
    >
      i
    </button>
  )
}
