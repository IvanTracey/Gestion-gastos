// Las dos fechas de un resumen de tarjeta: cierre y vencimiento.
// Controlado: recibe los textos de los <input type="date"> ("AAAA-MM-DD").
export default function FechasResumen({ cierre, vto, onCambiar }) {
  return (
    <div className="grilla-2">
      <label className="campo">
        <span>Cierra el</span>
        <input type="date" value={cierre} onChange={(e) => onCambiar({ cierre: e.target.value, vto })} />
      </label>
      <label className="campo">
        <span>Vence el</span>
        <input type="date" value={vto} onChange={(e) => onCambiar({ cierre, vto: e.target.value })} />
      </label>
    </div>
  )
}

// Texto de ayuda compartido (el mensaje que acordamos para las fechas).
export const AYUDA_FECHAS =
  'Ingresá las fechas que figuran en el resumen, así los gastos que cargues entran en el período real de la tarjeta. Los meses siguientes repiten estas fechas; si un mes cambian, las podés modificar de nuevo.'
