import { describir, esPositivo, montoConSigno, textoEstado } from '../services/presentacion.js'
import { fechaCorta } from '../services/formato.js'

// Una fila de la lista. Es un botón: al tocarla se abre el detalle.
export default function FilaMovimiento({ mov, categoriasPorId, mediosPorId, onTocar }) {
  const d = describir(mov, categoriasPorId, mediosPorId)
  const suma = esPositivo(mov)
  // Vencido (o atrasado, en cobros): en rojo y con "!", igual que en la Agenda.
  const estado = mov.estado === 'pendiente' ? textoEstado(mov) : null
  const vencida = estado === 'Vencido' || estado === 'Atrasado'

  return (
    <li>
      <button type="button" className="fila-mov" onClick={() => onTocar(mov)}>
        <span className="fila-mov-punto" style={{ background: d.color ?? 'var(--borde)' }} aria-hidden="true" />
        <span className="fila-mov-textos">
          <span className="fila-mov-titulo">{d.titulo}</span>
          {d.detalle && <span className="fila-mov-detalle">{d.detalle}</span>}
          {mov.estado === 'pendiente' && (
            <span className={`etiqueta-pendiente ${vencida ? 'vencida' : ''}`}>
              {vencida ? `! ${estado}` : estado}
              {mov.fechaVto ? ` · ${mov.tipo === 'ingreso' ? 'esperado' : 'vence'} ${fechaCorta(mov.fechaVto)}` : ''}
            </span>
          )}
        </span>
        <span
          className={`fila-mov-monto ${suma ? 'positivo' : ''} ${mov.estado === 'pendiente' ? 'pendiente' : ''} ${vencida ? 'vencida' : ''}`}
        >
          {montoConSigno(mov)}
        </span>
      </button>
    </li>
  )
}
