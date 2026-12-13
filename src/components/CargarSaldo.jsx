import { useState } from 'react'
import { sumarPartes } from '../services/calculos.js'
import { formatearEntradaMonto, formatearMoneda, parsearMonto } from '../services/formato.js'

let siguienteClave = 0
const nuevaParte = (nombre = '', editable = false) => ({ clave: ++siguienteClave, nombre, texto: '', editable })

// Un monto por moneda, con la opción "Sumar por partes": una fila por cada
// medio de pago (efectivo y dinero en cuenta; las tarjetas no van) y "+ Otro
// monto". La app suma y usa el total. Solo se guarda el total: el desglose es
// una ayuda para llegar a él.
function CampoSaldo({ moneda, medios, texto, onTexto }) {
  const [partes, setPartes] = useState(null) // null = se escribe el total directo
  const simbolo = moneda === 'USD' ? 'US$' : '$'
  const nombreMoneda = moneda === 'USD' ? 'Dólares' : 'Pesos'

  // Al cambiar una parte, el total se recalcula y pasa al campo principal.
  function cambiarPartes(nuevas) {
    setPartes(nuevas)
    const total = sumarPartes(nuevas.map((p) => p.texto))
    onTexto(total === null ? '' : formatearEntradaMonto(String(total).replace('.', ',')))
  }

  const cambiarParte = (clave, campos) =>
    cambiarPartes(partes.map((p) => (p.clave === clave ? { ...p, ...campos } : p)))

  function abrirPartes() {
    const filas = medios.map((m) => nuevaParte(m.nombre))
    cambiarPartes(filas.length ? filas : [nuevaParte('', true)])
  }

  const total = partes ? sumarPartes(partes.map((p) => p.texto)) : null

  return (
    <div className="campo-saldo">
      <span className="bloque-titulo">{nombreMoneda}</span>

      {partes === null ? (
        <>
          <div className="fila-monto chica">
            <span className="monto-simbolo" aria-hidden="true">
              {simbolo}
            </span>
            <input
              className="monto-input"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              aria-label={`Saldo en ${nombreMoneda.toLowerCase()}`}
              value={texto}
              onChange={(e) => onTexto(formatearEntradaMonto(e.target.value, texto))}
            />
          </div>
          <button type="button" className="boton-texto alinear-izquierda" onClick={abrirPartes}>
            Sumar por partes
          </button>
        </>
      ) : (
        <>
          <ul className="partes">
            {partes.map((p) => (
              <li key={p.clave} className="parte">
                {p.editable ? (
                  <input
                    className="parte-nombre-input"
                    placeholder="Otro (ej.: sobre)"
                    aria-label="Nombre (solo para ayudarte)"
                    value={p.nombre}
                    onChange={(e) => cambiarParte(p.clave, { nombre: e.target.value })}
                  />
                ) : (
                  <span className="parte-nombre">{p.nombre}</span>
                )}
                <span className="parte-monto">
                  <span aria-hidden="true">{simbolo}</span>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-label={`Monto en ${p.nombre || 'otro'}`}
                    value={p.texto}
                    onChange={(e) => cambiarParte(p.clave, { texto: formatearEntradaMonto(e.target.value, p.texto) })}
                  />
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="boton-texto alinear-izquierda"
            onClick={() => cambiarPartes([...partes, nuevaParte('', true)])}
          >
            + Otro monto
          </button>
          <p className="parte-total">
            <span>Total</span>
            <strong>{total === null ? '—' : formatearMoneda(total, moneda)}</strong>
          </p>
          <button type="button" className="boton-texto alinear-izquierda" onClick={() => setPartes(null)}>
            Escribir solo el total
          </button>
        </>
      )}
    </div>
  )
}

// Saldo real en pesos y en dólares. Lo usan "¿Cuánta plata tenés hoy?"
// (primer ingreso) y Ajustes → Ajustar saldo.
// `onConfirmar({ ARS, USD })`: número, o null en la moneda que quedó vacía.
export default function CargarSaldo({
  medios,
  onConfirmar,
  textoBoton,
  notaVacio = 'Si no tenés dólares, dejalo vacío.',
  ocupado = false,
  deshabilitado = false,
  error = '',
  children,
}) {
  const [textos, setTextos] = useState({ ARS: '', USD: '' })
  const [aviso, setAviso] = useState('')
  const cambiar = (moneda) => (texto) => setTextos((t) => ({ ...t, [moneda]: texto }))

  // Solo efectivo y dinero en cuenta: lo que se debe en tarjetas no es plata disponible.
  const disponibles = medios.filter((m) => !m.archivado && m.tipo !== 'credito')

  function confirmar(e) {
    e.preventDefault()
    const valores = {}
    for (const moneda of ['ARS', 'USD']) {
      const t = textos[moneda]
      valores[moneda] = t === '' ? null : parsearMonto(t)
      if (Number.isNaN(valores[moneda])) return setAviso('Revisá los montos: hay uno que no es un número.')
    }
    if (valores.ARS === null && valores.USD === null) return setAviso('Cargá al menos un monto.')
    setAviso('')
    onConfirmar(valores)
  }

  return (
    <form className="form-carga" onSubmit={confirmar} noValidate>
      <CampoSaldo moneda="ARS" medios={disponibles} texto={textos.ARS} onTexto={cambiar('ARS')} />
      <CampoSaldo moneda="USD" medios={disponibles} texto={textos.USD} onTexto={cambiar('USD')} />
      <p className="campo-ayuda">
        “Sumar por partes” es solo una ayuda para llegar al total: se guarda el saldo total, no el de cada uno por
        separado. {notaVacio}
      </p>

      {(aviso || error) && (
        <p className="error" role="alert">
          {aviso || error}
        </p>
      )}
      <button type="submit" className="boton-primario" disabled={ocupado || deshabilitado}>
        {ocupado ? 'Un momento…' : textoBoton}
      </button>
      {children}
    </form>
  )
}
