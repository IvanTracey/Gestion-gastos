import { IconFijo } from './Icons.jsx'
import { fechaCorta, formatearMoneda } from '../services/formato.js'
import { describir, montoConSigno, textoEstado } from '../services/presentacion.js'

// Una fila de la Agenda: qué es, cuándo vence y cuánto. Si ya venció, en rojo.
// Resumen de tarjeta como fila de "A pagar": "Visa MP · resumen", con lo que
// falta pagar (pesos y dólares). Si el período sigue abierto, lo aclara.
function FilaResumen({ item, onTocar }) {
  const { vencido } = item
  return (
    <li>
      <button type="button" className="fila-mov" onClick={() => onTocar(item)}>
        <span className="fila-mov-punto tarjeta" aria-hidden="true" />
        <span className="fila-mov-textos">
          <span className="fila-mov-titulo">{item.medio.nombre} · resumen</span>
          <span className={vencido ? 'etiqueta-vencido' : 'fila-mov-detalle'}>
            {vencido ? '! Vencido' : 'Vence'} el {fechaCorta(item.fechaVto)}
            {item.abierto && ` · abierto hasta el ${fechaCorta(item.periodo.cierre)}`}
          </span>
          {/* Un resumen cerrado se confirma con el que llega antes de pagarlo (PR #18). */}
          {item.confirmacion === 'falta' && <span className="etiqueta-pendiente">Falta confirmar el total</span>}
          {item.confirmacion === 'cambio' && (
            <span className="etiqueta-pendiente">! Cambió desde que lo confirmaste</span>
          )}
        </span>
        {/* Pesos y dólares uno abajo del otro, así el nombre no se corta. */}
        <span className="fila-mov-monto apilado">
          {(item.montos.ARS > 0 || !item.montos.USD) && <span>−{formatearMoneda(item.montos.ARS, 'ARS')}</span>}
          {item.montos.USD > 0 && <span>−{formatearMoneda(item.montos.USD, 'USD')}</span>}
        </span>
      </button>
    </li>
  )
}

// "6, 13, 20 y 27/1": los días de un fijo semanal agrupado.
function dias(ocurrencias) {
  const nums = ocurrencias.map((o) => o.fechaVto.getDate())
  const mes = ocurrencias[0].fechaVto.getMonth() + 1
  const lista = nums.length > 1 ? `${nums.slice(0, -1).join(', ')} y ${nums.at(-1)}` : `${nums[0]}`
  return `${lista}/${mes}`
}

export default function FilaPendiente({ mov, categoriasPorId, onTocar }) {
  if (mov.esResumen) return <FilaResumen item={mov} onTocar={onTocar} />
  const d = describir(mov, categoriasPorId, {})
  const estado = textoEstado(mov)
  const atrasado = estado === 'Vencido' || estado === 'Atrasado'

  return (
    <li>
      <button type="button" className="fila-mov" onClick={() => onTocar(mov)}>
        <span className="fila-mov-punto" style={{ background: d.color ?? 'var(--borde)' }} aria-hidden="true" />
        <span className="fila-mov-textos">
          <span className="fila-mov-titulo">
            {/* El alfiler: es un fijo (se repite). */}
            {mov.esFijo && (
              <span className="marca-fijo" role="img" aria-label="Fijo">
                <IconFijo />
              </span>
            )}
            {d.titulo}
            {mov.agrupado && ` · ${mov.ocurrencias.length} veces`}
          </span>
          <span className={atrasado ? 'etiqueta-vencido' : 'fila-mov-detalle'}>
            {/* "! Vencido el 9/12" · "Vence el 5/1" · "! Atrasado: esperado el 2/1" · "Esperado el 2/1" */}
            {mov.agrupado
              ? `${atrasado ? '! Vencidos' : mov.tipo === 'ingreso' ? 'Esperados' : 'Vencen'} el ${dias(mov.ocurrencias)}`
              : mov.tipo === 'ingreso'
                ? `${atrasado ? '! Atrasado: esperado' : 'Esperado'} el ${fechaCorta(mov.fechaVto)}`
                : `${atrasado ? '! Vencido' : 'Vence'} el ${fechaCorta(mov.fechaVto)}`}
          </span>
        </span>
        <span className={`fila-mov-monto ${mov.tipo === 'ingreso' ? 'positivo' : ''}`}>
          {/* ≈: monto aproximado (lo último que se pagó). */}
          {mov.esFijo && mov.fijo.aproximado && '≈ '}
          {montoConSigno(mov)}
        </span>
      </button>
    </li>
  )
}
