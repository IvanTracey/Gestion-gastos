import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatos } from '../context/useDatos.js'
import { useFijos } from '../hooks/useFijos.js'
import { useHoy } from '../hooks/useHoy.js'
import { estadoDeFijo, montoVigente, promedioMensual, proximoVencimiento, textoFrecuencia } from '../services/fijos.js'
import { fechaCorta, formatearMoneda } from '../services/formato.js'
import { totalPesosDolares } from '../services/presentacion.js'

// Ajustes → Gastos e ingresos fijos: todos juntos, con el próximo vencimiento.
// Tocar uno abre su detalle (FijoDetalle): editar, pausar, terminar e historial.
export default function Fijos() {
  const { fijos, categorias, mediosPago } = useDatos()
  const hoy = useHoy()
  const { movimientos, cargando } = useFijos(hoy)
  const [verTerminados, setVerTerminados] = useState(false)

  const filas = fijos
    .map((fijo) => ({
      fijo,
      estado: estadoDeFijo(fijo, hoy),
      proximo: proximoVencimiento(fijo, movimientos ?? [], hoy),
      nombre: fijo.concepto || categorias.find((c) => c.id === fijo.categoriaId)?.nombre || 'Fijo',
      color: categorias.find((c) => c.id === fijo.categoriaId)?.color,
      tarjeta: fijo.medioPagoId ? mediosPago.find((m) => m.id === fijo.medioPagoId)?.nombre : null,
    }))
    .sort((a, b) => (a.proximo ?? Infinity) - (b.proximo ?? Infinity) || a.nombre.localeCompare(b.nombre))
  const terminados = filas.filter((x) => x.estado === 'terminado')

  function detalle({ fijo, estado, proximo, tarjeta }) {
    const partes = [textoFrecuencia(fijo)]
    if (estado === 'pausado') partes.push('en pausa')
    else if (proximo && estado === 'activo') partes.push(`próximo ${fechaCorta(proximo)}`)
    if (tarjeta) partes.push(tarjeta)
    return partes.join(' · ')
  }

  const renglon = (x) => (
    <li key={x.fijo.id}>
      <Link to={`/ajustes/fijos/${x.fijo.id}`} className={`fila-mov lista-enlace ${x.estado}`}>
        <span className="fila-mov-punto" style={{ background: x.color }} aria-hidden="true" />
        <span className="fila-mov-textos">
          <span className="fila-mov-titulo">{x.nombre}</span>
          <span className="fila-mov-detalle">{detalle(x)}</span>
        </span>
        <span className="fila-mov-monto">
          {x.fijo.aproximado && '≈ '}
          {formatearMoneda(montoVigente(x.fijo, x.proximo ?? hoy), x.fijo.moneda)}
        </span>
      </Link>
    </li>
  )

  const grupo = (tipo, titulo) => {
    const suyas = filas.filter((x) => x.fijo.tipo === tipo && x.estado !== 'terminado')
    if (suyas.length === 0) return null
    const activos = suyas.filter((x) => x.estado === 'activo').map((x) => x.fijo)
    const porMes = { ARS: promedioMensual(activos, 'ARS', hoy), USD: promedioMensual(activos, 'USD', hoy) }
    return (
      <>
        <div className="seccion-titulo">
          <h2 className="subtitulo">{titulo}</h2>
          {activos.length > 0 && <span className="seccion-total">≈ {totalPesosDolares(porMes)} por mes</span>}
        </div>
        <ul className="lista">{suyas.map(renglon)}</ul>
      </>
    )
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Gastos e ingresos fijos</h1>
        </div>
      </header>

      {cargando ? (
        <p className="texto-suave">Cargando…</p>
      ) : fijos.length === 0 ? (
        <p className="lista-vacia">
          Todavía no tenés fijos. Tocá “+” y prendé “¿Estás creando un gasto fijo?” para lo que se repite (el alquiler,
          la luz, el sueldo).
        </p>
      ) : (
        <>
          {grupo('gasto', 'Gastos')}
          {grupo('ingreso', 'Ingresos')}
          {terminados.length > 0 && (
            <>
              <button
                type="button"
                className="boton-texto seccion-plegable"
                aria-expanded={verTerminados}
                onClick={() => setVerTerminados((v) => !v)}
              >
                Terminados ({terminados.length}) {verTerminados ? '▴' : '▾'}
              </button>
              {verTerminados && <ul className="lista">{terminados.map(renglon)}</ul>}
            </>
          )}
        </>
      )}
    </section>
  )
}
