import { Link } from 'react-router-dom'
import { diasHasta, vencenPronto } from '../services/calculos.js'
import { formatearMoneda } from '../services/formato.js'
import { describir, textoVence } from '../services/presentacion.js'
import { IconFijo } from './Icons.jsx'

const A_LA_VISTA = 3

// "Vence pronto", arriba del Inicio: lo vencido y lo que vence en los próximos
// 7 días (agendados, fijos y resúmenes de tarjeta, en pesos y en dólares). Si no
// hay nada, no aparece. Tocar uno abre su panel de pago en la Agenda.
// `oculto`: el ojo del Inicio tapa también estos montos.
export default function VencePronto({ items, hoy, categoriasPorId, oculto }) {
  const lista = vencenPronto(items, hoy)
  if (lista.length === 0) return null
  const vencidos = lista.filter((m) => diasHasta(m.fechaVto, hoy) < 0).length

  const plata = (monto, moneda) => (oculto ? `${moneda === 'USD' ? 'US$' : '$'} ••••` : formatearMoneda(monto, moneda))

  return (
    <div className={`tarjeta-dato vence-pronto ${vencidos ? 'con-vencidos' : ''}`}>
      <h2 className="etiqueta">
        {vencidos === 0 ? 'Vence pronto' : vencidos === lista.length ? '! Vencido' : '! Vencido y por vencer'}
      </h2>
      <ul className="lista">
        {lista.slice(0, A_LA_VISTA).map((m) => {
          const d = m.esResumen ? null : describir(m, categoriasPorId, {})
          return (
            <li key={m.id}>
              <Link to={`/agenda?ver=pagar&abrir=${encodeURIComponent(m.id)}`} className="fila-mov">
                <span
                  className={`fila-mov-punto ${m.esResumen ? 'tarjeta' : ''}`}
                  style={d ? { background: d.color ?? 'var(--borde)' } : undefined}
                  aria-hidden="true"
                />
                <span className="fila-mov-textos">
                  <span className="fila-mov-titulo">
                    {m.esFijo && (
                      <span className="marca-fijo" role="img" aria-label="Fijo">
                        <IconFijo />
                      </span>
                    )}
                    {d ? d.titulo : `${m.medio.nombre} · resumen`}
                  </span>
                  <span className={diasHasta(m.fechaVto, hoy) < 0 ? 'etiqueta-vencido' : 'fila-mov-detalle'}>
                    {textoVence(m.fechaVto, hoy)}
                  </span>
                </span>
                <span className="fila-mov-monto apilado">
                  {m.esResumen ? (
                    <>
                      {(m.montos.ARS > 0 || !m.montos.USD) && <span>{plata(m.montos.ARS, 'ARS')}</span>}
                      {m.montos.USD > 0 && <span>{plata(m.montos.USD, 'USD')}</span>}
                    </>
                  ) : (
                    <span>
                      {m.esFijo && m.fijo.aproximado && '≈ '}
                      {plata(m.monto, m.moneda)}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      {lista.length > A_LA_VISTA && (
        <Link to="/agenda?ver=pagar" className="vence-pronto-todos">
          Ver los {lista.length} en la Agenda ›
        </Link>
      )}
    </div>
  )
}
