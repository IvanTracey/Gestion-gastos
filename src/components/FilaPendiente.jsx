import { fechaCorta } from '../services/formato.js'
import { describir, montoConSigno, textoEstado } from '../services/presentacion.js'

// Una fila de "A pagar": qué es, cuándo vence y cuánto. Si ya venció, en rojo.
export default function FilaPendiente({ mov, categoriasPorId, onTocar }) {
  const d = describir(mov, categoriasPorId, {})
  const estado = textoEstado(mov)
  const atrasado = estado === 'Vencido' || estado === 'Atrasado'

  return (
    <li>
      <button type="button" className="fila-mov" onClick={() => onTocar(mov)}>
        <span className="fila-mov-punto" style={{ background: d.color ?? 'var(--borde)' }} aria-hidden="true" />
        <span className="fila-mov-textos">
          <span className="fila-mov-titulo">{d.titulo}</span>
          <span className={atrasado ? 'etiqueta-vencido' : 'fila-mov-detalle'}>
            {/* "! Vencido el 9/12" · "Vence el 5/1" · "! Atrasado: esperado el 2/1" · "Esperado el 2/1" */}
            {mov.tipo === 'ingreso'
              ? `${atrasado ? '! Atrasado: esperado' : 'Esperado'} el ${fechaCorta(mov.fechaVto)}`
              : `${atrasado ? '! Vencido' : 'Vence'} el ${fechaCorta(mov.fechaVto)}`}
          </span>
        </span>
        <span className={`fila-mov-monto ${mov.tipo === 'ingreso' ? 'positivo' : ''}`}>{montoConSigno(mov)}</span>
      </button>
    </li>
  )
}
