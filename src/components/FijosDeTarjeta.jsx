import { useState } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { claveDia, montoVigente, proximoCargo, textoFrecuencia } from '../services/fijos.js'
import { fechaCorta, formatearMoneda } from '../services/formato.js'
import { borrarFijo, omitirVencimientos, restaurarFijo, terminarFijo } from '../services/gastosService.js'
import { IconFijo } from './Icons.jsx'

// "Fijos en esta tarjeta" (al pie de cada tarjeta, en Agenda → Tarjetas): los
// fijos que se cargan solos en esta tarjeta, cuándo es el próximo cargo y
// cuánto. Tocar uno deja "Este mes no" y "Dejar de repetir desde este".
export default function FijosDeTarjeta({ medio, hoy }) {
  const { uid, fijos, categorias } = useDatos()
  const { mostrarAviso } = useAvisos()
  const [abierto, setAbierto] = useState(false)
  const [elegido, setElegido] = useState(null) // id del fijo con las opciones abiertas
  const [terminando, setTerminando] = useState(false)

  const deEstaTarjeta = fijos
    .filter((f) => f.medioPagoId === medio.id)
    .map((fijo) => ({ fijo, proximo: proximoCargo(fijo, hoy) }))
    .filter((x) => x.proximo)
    .sort((a, b) => a.proximo - b.proximo)
  if (deEstaTarjeta.length === 0) return null

  const nombre = (f) => f.concepto || categorias.find((c) => c.id === f.categoriaId)?.nombre || 'Fijo'
  const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })

  function esteMesNo({ fijo, proximo }) {
    const clave = claveDia(proximo)
    setElegido(null)
    omitirVencimientos(uid, fijo.id, [clave]).catch(falla)
    mostrarAviso({
      mensaje: `El ${fechaCorta(proximo)} no se carga ${nombre(fijo)}`,
      accion: { texto: 'Deshacer', alTocar: () => omitirVencimientos(uid, fijo.id, [clave], true).catch(falla) },
    })
  }

  // Desde el próximo cargo. Si es el primero, el fijo no llegó a usarse: se borra.
  function dejarDeRepetir({ fijo, proximo }) {
    setElegido(null)
    setTerminando(false)
    if (proximo <= fijo.desde) {
      borrarFijo(uid, fijo).catch(falla)
      mostrarAviso({
        mensaje: `${nombre(fijo)} borrado`,
        accion: { texto: 'Deshacer', alTocar: () => restaurarFijo(uid, fijo).catch(falla) },
      })
      return
    }
    const diaAnterior = new Date(proximo.getFullYear(), proximo.getMonth(), proximo.getDate() - 1)
    terminarFijo(uid, fijo.id, diaAnterior).catch(falla)
    mostrarAviso({
      mensaje: `${nombre(fijo)} deja de cargarse desde el ${fechaCorta(proximo)}`,
      accion: { texto: 'Deshacer', alTocar: () => terminarFijo(uid, fijo.id, fijo.hasta ?? null).catch(falla) },
    })
  }

  return (
    <div className="historial">
      <button
        type="button"
        className="boton-texto historial-boton"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        {abierto ? 'Ocultar fijos en esta tarjeta ▴' : `Fijos en esta tarjeta (${deEstaTarjeta.length}) ▾`}
      </button>
      {abierto && (
        <>
          <p className="texto-suave chico">Se cargan solos en el resumen el día que vencen.</p>
          <ul className="lista">
            {deEstaTarjeta.map((x) => {
              const { fijo, proximo } = x
              const monto = montoVigente(fijo, proximo)
              const abiertoEste = elegido === fijo.id
              return (
                <li key={fijo.id} className="fila-fijo-tarjeta">
                  <button
                    type="button"
                    className="fila-cuota boton-fila"
                    aria-expanded={abiertoEste}
                    onClick={() => {
                      setElegido(abiertoEste ? null : fijo.id)
                      setTerminando(false)
                    }}
                  >
                    <span className="fila-cuota-nombre">
                      <span className="marca-fijo">
                        <IconFijo />
                      </span>
                      {nombre(fijo)}
                      <span className="etiqueta-suave">
                        {' '}
                        · {textoFrecuencia(fijo).toLowerCase()} · próximo {fechaCorta(proximo)}
                      </span>
                    </span>
                    <span className="compra-periodo-monto">
                      {fijo.aproximado && '≈ '}
                      {formatearMoneda(monto, fijo.moneda)}
                    </span>
                  </button>
                  {abiertoEste &&
                    (!terminando ? (
                      <div className="grilla-2">
                        <button type="button" className="boton-secundario" onClick={() => esteMesNo(x)}>
                          {fijo.frecuencia === 'semanal' ? 'Esta vez no' : 'Este mes no'}
                        </button>
                        <button type="button" className="boton-secundario peligro" onClick={() => setTerminando(true)}>
                          Dejar de repetir
                        </button>
                      </div>
                    ) : (
                      <div className="detalle-confirmar" role="alert">
                        <p>
                          El cargo del {fechaCorta(proximo)} y los que siguen ya no se cargan en la {medio.nombre}. Lo
                          ya cargado queda como está.
                        </p>
                        <div className="grilla-2">
                          <button type="button" className="boton-secundario" onClick={() => setTerminando(false)}>
                            Cancelar
                          </button>
                          <button type="button" className="boton-peligro" onClick={() => dejarDeRepetir(x)}>
                            Sí, dejar de repetir
                          </button>
                        </div>
                      </div>
                    ))}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
