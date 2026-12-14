import { useState } from 'react'

// Botón "Borrar" con confirmación en dos pasos (sin ventanas del navegador).
// Se usa en el detalle de Movimientos y en el panel de la Agenda.
export default function ConfirmarBorrado({ texto = 'Borrar movimiento', onBorrar }) {
  const [confirmando, setConfirmando] = useState(false)
  if (!confirmando) {
    return (
      <button type="button" className="boton-secundario peligro" onClick={() => setConfirmando(true)}>
        {texto}
      </button>
    )
  }
  return (
    <div className="detalle-confirmar" role="alert">
      <p>¿Seguro que querés borrarlo? Vas a poder deshacerlo durante unos segundos.</p>
      <div className="grilla-2">
        <button type="button" className="boton-secundario" onClick={() => setConfirmando(false)}>
          Cancelar
        </button>
        <button type="button" className="boton-peligro" onClick={onBorrar}>
          Sí, borrar
        </button>
      </div>
    </div>
  )
}
