import { useState } from 'react'
import { CASOS_DE_GASTO } from '../services/guia.js'

// "¿Cómo es ese gasto?": los cuatro casos. Tocar uno muestra qué fecha va y qué
// pasa después; "Cargar uno así" prepara el formulario (`onElegir(preset)`).
export default function GuiaCarga({ onElegir }) {
  const [abierto, setAbierto] = useState(null)
  return (
    <div className="guia-carga">
      {CASOS_DE_GASTO.map((c) => {
        const este = abierto === c.id
        return (
          <div key={c.id} className={`guia-caso ${este ? 'abierto' : ''}`}>
            <button
              type="button"
              className="guia-caso-titulo"
              aria-expanded={este}
              onClick={() => setAbierto(este ? null : c.id)}
            >
              <span>
                <strong>{c.titulo}</strong>
                <span className="texto-suave chico">{c.ejemplo}</span>
              </span>
              <span aria-hidden="true">{este ? '▴' : '▾'}</span>
            </button>
            {este && (
              <div className="guia-caso-detalle">
                <p>
                  <strong>¿Qué fecha va?</strong> {c.fecha}
                </p>
                <p className="texto-suave">{c.detalle}</p>
                <button type="button" className="boton-primario" onClick={() => onElegir(c.preset)}>
                  Cargar uno así
                </button>
              </div>
            )}
          </div>
        )
      })}
      <p className="campo-ayuda">Con los ingresos es igual: ya lo cobraste, lo vas a cobrar o se repite.</p>
    </div>
  )
}
