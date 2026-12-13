import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import CrearOpcion from '../components/CrearOpcion.jsx'
import EditarCategoria from '../components/EditarCategoria.jsx'
import ElegirSugeridas from '../components/ElegirSugeridas.jsx'
import { Chip, Segmentado } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { aplicarSugeridas, crearCategoria, reactivarCategoria } from '../services/gastosService.js'
import {
  buscarPorNombre,
  colorSiguiente,
  marcadasIniciales,
  ordenarCategorias,
  planSugeridas,
} from '../services/opciones.js'
import { CATEGORIAS_SUGERIDAS } from '../services/sugeridos.js'

// Ajustes → Categorías: elegir qué categorías y subcategorías tener.
// - Tocar una categoría: renombrar, color, subcategorías y quitarla.
// - "Revisar sugeridas": marcar y desmarcar las sugeridas de una sola vez.
// - "Archivadas": las que se usaron y se quitaron; se pueden reactivar.
// El tipo (gastos o ingresos) va en la dirección: /ajustes/categorias?tipo=ingreso
export default function Categorias() {
  const { uid, categorias } = useDatos()
  const { mostrarAviso } = useAvisos()
  const [params, setParams] = useSearchParams()
  const tipo = params.get('tipo') === 'ingreso' ? 'ingreso' : 'gasto'
  const [elegidaId, setElegidaId] = useState(null)
  const [creando, setCreando] = useState(false)
  const [revisando, setRevisando] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [errorSugeridas, setErrorSugeridas] = useState('')
  const [verArchivadas, setVerArchivadas] = useState(false)

  const activas = ordenarCategorias(categorias, tipo)
  const archivadas = categorias.filter((c) => c.tipo === tipo && c.archivada)
  const cerrar = useCallback(() => setElegidaId(null), [])
  const cerrarRevision = useCallback(() => setRevisando(false), [])

  // Aviso al instante (la escritura es optimista) y otro si el servidor la rechaza.
  function avisar(mensaje, listo) {
    mostrarAviso({ mensaje })
    listo?.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  function nueva(nombre) {
    const existente = buscarPorNombre(categorias, nombre, (c) => c.tipo === tipo)
    if (existente && !existente.archivada) throw new Error(`Ya tenés "${existente.nombre}"`)
    if (existente) {
      avisar(`"${existente.nombre}" estaba archivada: la reactivamos`, reactivarCategoria(uid, existente.id))
    } else {
      const orden = Math.max(0, ...categorias.map((c) => c.orden ?? 0)) + 1
      const { listo } = crearCategoria(uid, { nombre, tipo, color: colorSiguiente(categorias), orden })
      avisar('Categoría creada', listo)
    }
    setCreando(false)
  }

  async function aplicar(marcadas) {
    const plan = planSugeridas(CATEGORIAS_SUGERIDAS, categorias, marcadas)
    if (!plan.crear.length && !plan.reactivar.length && !plan.quitar.length) return setRevisando(false)
    setAplicando(true)
    setErrorSugeridas('')
    try {
      const { archivadas: arch } = await aplicarSugeridas(uid, plan)
      setRevisando(false)
      mostrarAviso({
        mensaje: arch
          ? `Listo. ${arch === 1 ? '1 categoría quedó archivada porque tenía' : `${arch} quedaron archivadas porque tenían`} movimientos.`
          : 'Listo, categorías actualizadas',
        duracion: 6000,
      })
    } catch (e) {
      console.error(e)
      setErrorSugeridas('No se pudo aplicar. Revisá tu conexión y probá de nuevo.')
    } finally {
      setAplicando(false)
    }
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Categorías</h1>
        </div>
      </header>

      <Segmentado
        className="ancho-completo"
        etiqueta="Tipo de categoría"
        valor={tipo}
        onCambiar={(t) => setParams({ tipo: t }, { replace: true })}
        opciones={[
          { valor: 'gasto', texto: 'Gastos' },
          { valor: 'ingreso', texto: 'Ingresos' },
        ]}
      />
      <p className="campo-ayuda nota-orden">Ordenadas por uso: las que más usás aparecen primero, también al cargar.</p>

      <ul className="lista">
        {activas.map((c) => {
          const subs = (c.subcategorias ?? []).filter((s) => !s.archivada)
          return (
            <li key={c.id}>
              <button type="button" className="fila-mov" onClick={() => setElegidaId(c.id)}>
                <span className="fila-mov-punto" style={{ background: c.color }} aria-hidden="true" />
                <span className="fila-mov-textos">
                  <span className="fila-mov-titulo">{c.nombre}</span>
                  {subs.length > 0 && <span className="fila-mov-detalle">{subs.map((s) => s.nombre).join(' · ')}</span>}
                </span>
                <span className="texto-suave" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {creando ? (
        <CrearOpcion
          placeholder={tipo === 'gasto' ? 'Nueva categoría de gastos' : 'Nueva categoría de ingresos'}
          onCrear={nueva}
          onCancelar={() => setCreando(false)}
        />
      ) : (
        <div className="chips">
          <Chip className="chip-nueva" onClick={() => setCreando(true)}>
            + Nueva categoría
          </Chip>
          <Chip className="chip-suave" onClick={() => setRevisando(true)}>
            Revisar sugeridas
          </Chip>
        </div>
      )}

      {archivadas.length > 0 && (
        <>
          <button
            type="button"
            className="boton-texto seccion-plegable"
            aria-expanded={verArchivadas}
            onClick={() => setVerArchivadas((v) => !v)}
          >
            Archivadas ({archivadas.length}) {verArchivadas ? '▴' : '▾'}
          </button>
          {verArchivadas && (
            <ul className="lista">
              {archivadas.map((c) => (
                <li key={c.id} className="fila-archivada">
                  <span className="fila-mov-punto" style={{ background: c.color }} aria-hidden="true" />
                  <span className="fila-mov-textos">
                    <span className="fila-mov-titulo">{c.nombre}</span>
                  </span>
                  <button
                    type="button"
                    className="boton-texto"
                    onClick={() => avisar('Categoría reactivada', reactivarCategoria(uid, c.id))}
                  >
                    Reactivar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <BottomSheet abierto={Boolean(elegidaId)} onCerrar={cerrar} titulo="Editar categoría">
        {elegidaId && <EditarCategoria key={elegidaId} categoriaId={elegidaId} onAviso={avisar} onCerrar={cerrar} />}
      </BottomSheet>

      <BottomSheet abierto={revisando} onCerrar={cerrarRevision} titulo="Categorías sugeridas">
        {revisando && (
          <>
            <p className="texto-suave">
              Marcá las que querés tener. Las que desmarques se borran si nunca las usaste, o se archivan si tienen
              movimientos. Tus categorías propias no se tocan.
            </p>
            <ElegirSugeridas
              iniciales={marcadasIniciales(CATEGORIAS_SUGERIDAS, categorias)}
              onConfirmar={aplicar}
              textoBoton="Aplicar"
              ocupado={aplicando}
              error={errorSugeridas}
            />
          </>
        )}
      </BottomSheet>
    </section>
  )
}
