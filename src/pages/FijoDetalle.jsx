import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import EditarFijo from '../components/EditarFijo.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useFijos } from '../hooks/useFijos.js'
import { useHoy } from '../hooks/useHoy.js'
import {
  cambiosAlPausar,
  cambiosAlReanudar,
  estadoDeFijo,
  historialDeFijo,
  montoVigente,
  proximoVencimiento,
  sinPausa,
  textoFrecuencia,
  vencidosDelFijo,
} from '../services/fijos.js'
import { fechaAInput, fechaCorta, fechaDesdeInput, formatearMoneda } from '../services/formato.js'
import { cambiarFijo, comoEstaba, dejarDeRepetir, escucharPagosDeFijo } from '../services/gastosService.js'

const porcentaje = (cambio) => `${cambio > 0 ? '▲' : '▼'} ${Math.abs(Math.round(cambio * 100))} %`

// Un gasto o ingreso fijo: cuándo es el próximo, editarlo, pausarlo, terminarlo
// y ver cómo cambió el monto, año por año.
export default function FijoDetalle() {
  const { id } = useParams()
  const navegar = useNavigate()
  // Desde "Poné la app al día" se vuelve ahí; si no, a la lista de Ajustes.
  const vuelta = useLocation().state?.desde ?? '/ajustes/fijos'
  const { uid, fijos, categorias, mediosPago, cargando } = useDatos()
  const { mostrarAviso } = useAvisos()
  const hoy = useHoy()
  const { movimientos, pendientes, cargando: cargandoPagos } = useFijos(hoy)
  const [pagos, setPagos] = useState(null) // null = cargando
  const [anioElegido, setAnioElegido] = useState(null)
  const [editando, setEditando] = useState(false)
  const [terminando, setTerminando] = useState(null) // la fecha elegida ("AAAA-MM-DD") o null
  const cerrarEdicion = useCallback(() => setEditando(false), [])

  useEffect(() => {
    if (!uid) return
    return escucharPagosDeFijo(uid, id, setPagos, (e) => {
      console.error(e)
      setPagos([])
    })
  }, [uid, id])

  const volver = (
    <Link to={vuelta} className="volver">
      ‹ Gastos e ingresos fijos
    </Link>
  )
  const fijo = fijos.find((f) => f.id === id)
  if (!fijo || cargandoPagos) {
    return (
      <section>
        <header className="pantalla-header">{volver}</header>
        <p className="texto-suave">{cargando || cargandoPagos ? 'Cargando…' : 'Este fijo ya no existe.'}</p>
      </section>
    )
  }

  const esGasto = fijo.tipo === 'gasto'
  const estado = estadoDeFijo(fijo, hoy)
  const categoria = categorias.find((c) => c.id === fijo.categoriaId)
  const subcategoria = categoria?.subcategorias?.find((s) => s.id === fijo.subcategoriaId)
  const nombre = fijo.concepto || categoria?.nombre || 'Fijo'
  // En pausa, el próximo es el que tendría al reanudarlo: sirve para editarlo o terminarlo igual.
  const proximo = proximoVencimiento(sinPausa(fijo), movimientos ?? [], hoy)
  const vencidos = vencidosDelFijo(pendientes, fijo.id, hoy).length
  const tarjeta = fijo.medioPagoId ? mediosPago.find((m) => m.id === fijo.medioPagoId) : null

  const historial = historialDeFijo(pagos ?? [])
  const anios = [...new Set(historial.map((h) => h.mov.fijo.fecha.getFullYear()))] // del más nuevo al más viejo
  const anio = anios.includes(anioElegido) ? anioElegido : anios[0]
  const delAnio = historial.filter((h) => h.mov.fijo.fecha.getFullYear() === anio)
  const totalAnio = delAnio.reduce((suma, h) => suma + h.mov.monto, 0)
  const lugar = anios.indexOf(anio)

  const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })

  function guardar(cambios, mensaje) {
    const antes = comoEstaba(fijo, cambios)
    const despues = { ...fijo, ...cambios }
    cambiarFijo(uid, fijo, cambios).catch(falla)
    mostrarAviso({
      mensaje,
      accion: { texto: 'Deshacer', alTocar: () => cambiarFijo(uid, despues, antes).catch(falla) },
    })
  }

  function terminar() {
    const fecha = fechaDesdeInput(terminando)
    const { borrado, listo, deshacer } = dejarDeRepetir(uid, fijo, fecha)
    listo.catch(falla)
    setTerminando(null)
    mostrarAviso({
      mensaje: borrado ? 'Fijo borrado' : `Deja de repetirse desde el ${fechaCorta(fecha)}`,
      accion: { texto: 'Deshacer', alTocar: () => deshacer().catch(falla) },
    })
    if (borrado) navegar(vuelta, { replace: true })
  }

  const filas = [
    [
      'Próximo',
      estado === 'terminado'
        ? null
        : estado === 'pausado'
          ? 'En pausa'
          : proximo
            ? fechaCorta(proximo)
            : 'Ninguno por ahora',
    ],
    ['Se repite', textoFrecuencia(fijo)],
    [estado === 'terminado' ? 'Terminó' : 'Termina', fijo.hasta ? fechaCorta(fijo.hasta) : null],
    ['Categoría', subcategoria ? `${categoria.nombre} · ${subcategoria.nombre}` : categoria?.nombre],
    ['Se paga', !esGasto ? null : tarjeta ? `Solo, con la ${tarjeta.nombre}` : 'Desde la Agenda, con lo que elijas'],
  ].filter(([, valor]) => valor)

  return (
    <section>
      <header className="pantalla-header">
        <div>
          {volver}
          <h1>{nombre}</h1>
        </div>
      </header>

      <div className="detalle-mov">
        <p className="detalle-monto">
          {fijo.aproximado && '≈ '}
          {formatearMoneda(montoVigente(fijo, proximo ?? hoy), fijo.moneda)}
        </p>
        <dl className="detalle-datos">
          {filas.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt>{etiqueta}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>

        {vencidos > 0 && (
          <Link to={`/agenda?ver=${esGasto ? 'pagar' : 'cobrar'}`} className="aviso aviso-enlace">
            ! {vencidos === 1 ? 'Hay un vencimiento' : `Hay ${vencidos} vencimientos`} sin{' '}
            {esGasto ? 'pagar' : 'cobrar'}. Ver en la Agenda ›
          </Link>
        )}

        {estado !== 'activo' && (
          <button
            type="button"
            className="boton-primario"
            onClick={() => guardar(cambiosAlReanudar(fijo, mediosPago, hoy), 'Vuelve a repetirse')}
          >
            {estado === 'pausado' ? 'Reanudar' : 'Volver a repetir'}
          </button>
        )}
        {estado === 'pausado' && (
          <p className="campo-ayuda">Al reanudarlo, lo que habría vencido durante la pausa no se reclama.</p>
        )}

        {estado !== 'terminado' && proximo && terminando === null && (
          <>
            <button type="button" className="boton-secundario acento" onClick={() => setEditando(true)}>
              Editar
            </button>
            <div className="grilla-2 botones-fijo">
              {estado === 'activo' && (
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => guardar(cambiosAlPausar(hoy), 'En pausa desde mañana')}
                >
                  Pausar
                </button>
              )}
              <button
                type="button"
                className="boton-secundario peligro"
                onClick={() => setTerminando(fechaAInput(proximo))}
              >
                Terminar
              </button>
            </div>
          </>
        )}

        {terminando !== null && (
          <div className="detalle-confirmar">
            <label className="campo">
              <span>¿Desde cuándo deja de repetirse?</span>
              <input
                type="date"
                value={terminando}
                min={fechaAInput(hoy)}
                onChange={(e) => setTerminando(e.target.value)}
              />
              <span className="campo-ayuda">
                Lo que vence ese día y después ya no aparece. Lo que ya {esGasto ? 'pagaste' : 'cobraste'} queda como
                está.
              </span>
            </label>
            <div className="grilla-2">
              <button type="button" className="boton-secundario" onClick={() => setTerminando(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="boton-peligro"
                disabled={!terminando || terminando < fechaAInput(hoy)}
                onClick={terminar}
              >
                Sí, terminar
              </button>
            </div>
          </div>
        )}
      </div>

      <h2 className="subtitulo">{esGasto ? 'Lo que pagaste' : 'Lo que cobraste'}</h2>
      {pagos === null ? (
        <p className="texto-suave">Cargando…</p>
      ) : historial.length === 0 ? (
        <p className="lista-vacia">Todavía no hay {esGasto ? 'pagos' : 'cobros'} de este fijo.</p>
      ) : (
        <>
          <div className="selector-mes">
            <button
              type="button"
              className="boton-icono"
              aria-label="Año anterior"
              disabled={lugar === anios.length - 1}
              onClick={() => setAnioElegido(anios[lugar + 1])}
            >
              ‹
            </button>
            <span className="selector-mes-nombre">
              {anio} · {formatearMoneda(totalAnio, fijo.moneda)}
            </span>
            <button
              type="button"
              className="boton-icono"
              aria-label="Año siguiente"
              disabled={lugar === 0}
              onClick={() => setAnioElegido(anios[lugar - 1])}
            >
              ›
            </button>
          </div>
          <ul className="lista">
            {delAnio.map(({ mov, cambio }) => (
              <li key={mov.id} className="fila-mov">
                <span className="fila-mov-textos">
                  <span className="fila-mov-titulo">{fechaCorta(mov.fijo.fecha)}</span>
                  <span className="fila-mov-detalle">
                    {mediosPago.find((m) => m.id === mov.medioPagoId)?.nombre ?? ''}
                  </span>
                </span>
                {cambio !== null && Math.abs(cambio) >= 0.005 && (
                  <span className={`cambio-monto ${cambio > 0 === esGasto ? 'sube' : 'baja'}`}>
                    {porcentaje(cambio)}
                  </span>
                )}
                <span className="fila-mov-monto">{formatearMoneda(mov.monto, mov.moneda)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <BottomSheet abierto={editando} onCerrar={cerrarEdicion} titulo={`Editar ${nombre}`}>
        {editando && proximo && (
          <EditarFijo
            fijo={fijo}
            proximo={proximo}
            vencidos={vencidos}
            hoy={hoy}
            onGuardar={(cambios) => {
              setEditando(false)
              guardar(cambios, 'Cambios guardados')
            }}
          />
        )}
      </BottomSheet>
    </section>
  )
}
