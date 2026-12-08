// Pantalla de inicio: el resumen del mes.
// Por ahora muestra la estructura con valores vacíos. Cuando conectemos los
// datos, estos números van a salir de gastosService.
import { useState } from 'react'

export default function Inicio() {
  // El mes se calcula una sola vez al abrir la pantalla (inicializador de useState).
  const [mes] = useState(() => new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }))

  return (
    <section>
      <header className="pantalla-header">
        <h1 className="capitalizar">{mes}</h1>
        <div className="selector-moneda" role="group" aria-label="Moneda">
          <button type="button" className="activo">ARS</button>
          <button type="button">USD</button>
        </div>
      </header>

      <div className="tarjeta-dato destacada">
        <span className="etiqueta">Disponible</span>
        <span className="valor grande">$ —</span>
      </div>

      <div className="grilla-2">
        <div className="tarjeta-dato">
          <span className="etiqueta">Gastado</span>
          <span className="valor">$ —</span>
        </div>
        <div className="tarjeta-dato">
          <span className="etiqueta">Pendiente</span>
          <span className="valor alerta">$ —</span>
        </div>
      </div>

      <div className="tarjeta-dato libre">
        <span className="etiqueta">Te queda libre</span>
        <span className="valor">$ —</span>
      </div>

      <h2 className="subtitulo">En qué gastaste</h2>
      <p className="texto-suave">Cuando cargues gastos, acá vas a ver cuánto se fue en cada categoría.</p>
    </section>
  )
}
