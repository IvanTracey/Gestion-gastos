// Lista de la Agenda (A pagar o A cobrar), agrupada por mes con subtotales.
// Separada de Agenda.jsx para que la pantalla sea más fácil de leer.

import FilaPendiente from './FilaPendiente.jsx'
import { GRUPOS_VENCIMIENTO, grupoDeVencimiento } from '../services/calculos.js'
import { inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { totalTexto } from '../services/presentacion.js'

// Primera palabra de "Diciembre 2026".
const soloMes = (fecha) => nombreMes(fecha).split(' ')[0]

// Título de cada grupo de la lista.
function tituloGrupo(grupo, tipo, hoy) {
  if (grupo === 'vencido') return tipo === 'pagar' ? '! Vencidos' : '! Atrasados'
  if (grupo === 'actual') return soloMes(hoy)
  if (grupo === 'siguiente') return soloMes(sumarMeses(inicioDeMes(hoy), 1))
  return 'Más adelante'
}

// Lista de pagos o cobros agrupada por mes, con el subtotal de cada grupo.
// Solo aparecen los grupos que tienen algo.
export default function ListaPorMes({ movs, tipo, hoy, categoriasPorId, onTocar, sumar }) {
  const grupos = GRUPOS_VENCIMIENTO.map((g) => ({
    grupo: g,
    movs: movs.filter((m) => grupoDeVencimiento(m.fechaVto, hoy) === g),
  })).filter((g) => g.movs.length > 0)
  return grupos.map(({ grupo, movs: delGrupo }) => (
    <div key={grupo} className={`grupo-mes ${grupo === 'vencido' ? 'vencido' : ''}`}>
      <div className="grupo-mes-titulo">
        <span>{tituloGrupo(grupo, tipo, hoy)}</span>
        <span>{totalTexto(delGrupo, sumar)}</span>
      </div>
      <ul className="lista">
        {delGrupo.map((mov) => (
          <FilaPendiente key={mov.id} mov={mov} categoriasPorId={categoriasPorId} onTocar={onTocar} />
        ))}
      </ul>
    </div>
  ))
}
