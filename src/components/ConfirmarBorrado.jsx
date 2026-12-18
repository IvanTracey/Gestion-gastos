import { useState } from 'react'

// Botón "Borrar" con confirmación en dos pasos (sin ventanas del navegador).
// Se usa en el detalle de Movimientos y en el panel de la Agenda.
// `aviso`: qué pasa al borrar, si hay algo más que decir (por ejemplo, en un fijo).
export default function ConfirmarBorrado({ texto = 'Borrar movimiento', aviso = null, onBorrar }) {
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
      <p>¿Seguro que querés borrarlo? {aviso && `${aviso} `}Vas a poder deshacerlo durante unos segundos.</p>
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
