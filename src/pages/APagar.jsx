import { useCallback, useEffect, useMemo, useState } from 'react'
import BottomSheet from '../components/BottomSheet.jsx'
import FilaPendiente from '../components/FilaPendiente.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { totalPendiente, totalPorCobrar } from '../services/calculos.js'
import { formatearMoneda } from '../services/formato.js'
import { escucharPendientes } from '../services/gastosService.js'

// Total de una sección por moneda: "$ 45.000 · US$ 20" (los dólares solo si hay).
function totalTexto(movs, sumar) {
  const ars = sumar(movs, 'ARS')
  const usd = sumar(movs, 'USD')
  return [formatearMoneda(ars, 'ARS'), usd ? formatearMoneda(usd, 'USD') : null].filter(Boolean).join(' · ')
}

// Ordenados por vencimiento: lo más urgente (o ya vencido) primero.
const porVencimiento = (a, b) => a.fechaVto - b.fechaVto

// "A pagar": tarjetas (llega con el PR de tarjetas), otros pendientes y lo que
// falta cobrar. Tocar uno abre "Marcar como pagado/cobrado".
export default function APagar() {
  const { uid, categorias } = useDatos()
  const { mostrarAviso } = useAvisos()
  const [pendientes, setPendientes] = useState(null) // null = cargando
  const [elegido, setElegido] = useState(null)

  useEffect(() => {
    if (!uid) return
    return escucharPendientes(uid, setPendientes, (e) => {
      console.error(e)
      mostrarAviso({ mensaje: 'No se pudieron cargar los pendientes. Revisá tu conexión.', error: true })
    })
  }, [uid, mostrarAviso])

  const categoriasPorId = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c])), [categorias])
  const aPagar = useMemo(
    () => (pendientes ?? []).filter((m) => m.tipo !== 'ingreso').sort(porVencimiento),
    [pendientes],
  )
  const aCobrar = useMemo(
    () => (pendientes ?? []).filter((m) => m.tipo === 'ingreso').sort(porVencimiento),
    [pendientes],
  )
  const cerrar = useCallback(() => setElegido(null), [])

  function alConfirmar(listo) {
    const esIngreso = elegido.tipo === 'ingreso'
    setElegido(null)
    mostrarAviso({ mensaje: esIngreso ? 'Marcado como cobrado' : 'Marcado como pagado' })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  return (
    <section>
      <header className="pantalla-header">
        <h1>A pagar</h1>
      </header>

      <h2 className="subtitulo">Tarjetas</h2>
      <p className="texto-suave">Cierre, vencimiento y total de cada tarjeta. Próximamente.</p>

      <div className="seccion-titulo">
        <h2 className="subtitulo">Otros pendientes</h2>
        {aPagar.length > 0 && <span className="seccion-total alerta">{totalTexto(aPagar, totalPendiente)}</span>}
      </div>
      {pendientes === null ? (
        <p className="texto-suave">Cargando…</p>
      ) : aPagar.length === 0 ? (
        <p className="texto-suave">
          No tenés pagos agendados. Para agendar uno, prendé “Lo pago más adelante” al cargarlo.
        </p>
      ) : (
        <ul className="lista">
          {aPagar.map((mov) => (
            <FilaPendiente key={mov.id} mov={mov} categoriasPorId={categoriasPorId} onTocar={setElegido} />
          ))}
        </ul>
      )}

      <div className="seccion-titulo">
        <h2 className="subtitulo">Por cobrar</h2>
        {aCobrar.length > 0 && <span className="seccion-total positivo">{totalTexto(aCobrar, totalPorCobrar)}</span>}
      </div>
      {pendientes !== null && aCobrar.length === 0 ? (
        <p className="texto-suave">No tenés cobros agendados.</p>
      ) : (
        <ul className="lista">
          {aCobrar.map((mov) => (
            <FilaPendiente key={mov.id} mov={mov} categoriasPorId={categoriasPorId} onTocar={setElegido} />
          ))}
        </ul>
      )}

      <BottomSheet
        abierto={Boolean(elegido)}
        onCerrar={cerrar}
        titulo={elegido?.tipo === 'ingreso' ? 'Marcar como cobrado' : 'Marcar como pagado'}
      >
        {elegido && <MarcarPagado mov={elegido} onListo={alConfirmar} />}
      </BottomSheet>
    </section>
  )
}
