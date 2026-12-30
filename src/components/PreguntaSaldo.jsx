import { fechaCorta } from '../services/formato.js'
import { Bloque, Chip } from './Opciones.jsx'

// "¿Ya estaba descontado de tu saldo?": aparece cuando algo se pagó (o se cobró)
// antes del día en que el usuario cargó su saldo (`desde`, ver anteriorAlSaldo).
// Lo normal es que sí: ese saldo era lo que quedaba después de pagarlo.
export default function PreguntaSaldo({ desde, valor, onCambiar, esIngreso = false }) {
  if (!desde) return null
  return (
    <Bloque
      titulo={esIngreso ? '¿Ya estaba en tu saldo?' : '¿Ya estaba descontado de tu saldo?'}
      nota={
        valor
          ? `Cargaste tu saldo el ${fechaCorta(desde)} y esto es de antes: queda registrado, pero tu disponible no cambia.`
          : `Tu disponible ${esIngreso ? 'sube' : 'baja'} por este monto, aunque sea de antes del ${fechaCorta(desde)}, cuando cargaste tu saldo.`
      }
    >
      <div className="chips">
        <Chip activo={valor} onClick={() => onCambiar(true)}>
          Sí, ya estaba
        </Chip>
        <Chip activo={!valor} onClick={() => onCambiar(false)}>
          {esIngreso ? 'No, sumalo' : 'No, restalo'}
        </Chip>
      </div>
    </Bloque>
  )
}
