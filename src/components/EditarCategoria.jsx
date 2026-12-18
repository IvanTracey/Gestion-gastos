import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import {
  contarUsos,
  crearSubcategoria,
  editarCategoria,
  quitarCategoria,
  quitarSubcategoria,
  reactivarSubcategoria,
  renombrarSubcategoria,
} from '../services/gastosService.js'
import { buscarPorNombre, COLORES, NOMBRE_MAX } from '../services/opciones.js'
import CrearOpcion from './CrearOpcion.jsx'
import { Bloque, Chip } from './Opciones.jsx'
import QuitarOpcion from './QuitarOpcion.jsx'

// Panel para editar una categoría: nombre, color, subcategorías y quitarla.
// `categoriaId` (y no el objeto) para leerla siempre actualizada de useDatos:
// así, al agregar una subcategoría, la lista se ve al instante.
// `onAviso(mensaje, listo)` muestra un aviso y avisa si el servidor rechaza el cambio.
export default function EditarCategoria({ categoriaId, onAviso, onCerrar }) {
  const { uid, categorias } = useDatos()
  const categoria = categorias.find((c) => c.id === categoriaId)
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [color, setColor] = useState(categoria?.color ?? COLORES[0])
  const [error, setError] = useState('')
  const [creando, setCreando] = useState(false)
  const [editandoSub, setEditandoSub] = useState(null) // id de la subcategoría abierta

  if (!categoria) return null // se borró mientras el panel estaba abierto

  const activas = (categoria.subcategorias ?? []).filter((s) => !s.archivada)
  const archivadas = (categoria.subcategorias ?? []).filter((s) => s.archivada)

  function guardar() {
    setError('')
    try {
      onAviso('Cambios guardados', editarCategoria(uid, categoria, { nombre, color }, categorias))
      onCerrar() // vuelve a la lista de categorías
    } catch (e) {
      setError(e.message)
    }
  }

  function nuevaSub(nombreSub) {
    const existente = buscarPorNombre(categoria.subcategorias ?? [], nombreSub)
    if (existente && !existente.archivada) throw new Error(`Ya tenés "${existente.nombre}"`)
    const listo = existente
      ? reactivarSubcategoria(uid, categoria, existente.id)
      : crearSubcategoria(uid, categoria.id, nombreSub).listo
    onAviso(existente ? `"${existente.nombre}" estaba archivada: la reactivamos` : 'Subcategoría agregada', listo)
    setCreando(false)
  }

  function quitar(usos) {
    onAviso(usos > 0 ? 'Categoría archivada' : 'Categoría borrada', quitarCategoria(uid, categoria, usos))
    onCerrar()
  }

  return (
    <div className="form-carga">
      <label className="campo">
        <span>Nombre</span>
        <input value={nombre} maxLength={NOMBRE_MAX} onChange={(e) => setNombre(e.target.value)} />
      </label>

      <Bloque titulo="Color">
        <div className="chips" role="radiogroup" aria-label="Color">
          {COLORES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={`Color ${c}`}
              className={`muestra-color ${color === c ? 'activo' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </Bloque>

      {error && <p className="error">{error}</p>}
      <button type="button" className="boton-primario" onClick={guardar}>
        Guardar nombre y color
      </button>

      <Bloque titulo="Subcategorías">
        <ul className="lista">
          {activas.map((s) =>
            editandoSub === s.id ? (
              <li key={s.id}>
                <EditarSub
                  sub={s}
                  onRenombrar={(n) => {
                    onAviso('Subcategoría renombrada', renombrarSubcategoria(uid, categoria, s.id, n))
                    setEditandoSub(null)
                  }}
                  onQuitar={(usos) => {
                    onAviso(
                      usos > 0 ? 'Subcategoría archivada' : 'Subcategoría borrada',
                      quitarSubcategoria(uid, categoria, s.id, usos),
                    )
                    setEditandoSub(null)
                  }}
                  contar={() => contarUsos(uid, 'subcategoriaId', s.id)}
                  onCancelar={() => setEditandoSub(null)}
                />
              </li>
            ) : (
              <li key={s.id}>
                <button type="button" className="fila-mov" onClick={() => setEditandoSub(s.id)}>
                  <span className="fila-mov-textos">
                    <span className="fila-mov-titulo">{s.nombre}</span>
                  </span>
                  <span className="texto-suave" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ),
          )}
        </ul>
        {activas.length === 0 && <p className="lista-vacia">Todavía no tiene subcategorías.</p>}
        {creando ? (
          <CrearOpcion
            placeholder={`Nueva subcategoría de ${categoria.nombre}`}
            onCrear={nuevaSub}
            onCancelar={() => setCreando(false)}
          />
        ) : (
          <div className="chips">
            <Chip className="chip-nueva" onClick={() => setCreando(true)}>
              + Nueva subcategoría
            </Chip>
          </div>
        )}
        {archivadas.length > 0 && (
          <div className="chips">
            {archivadas.map((s) => (
              <Chip
                key={s.id}
                className="chip-suave"
                onClick={() => onAviso('Subcategoría reactivada', reactivarSubcategoria(uid, categoria, s.id))}
              >
                {s.nombre} <span className="chip-detalle">archivada · reactivar</span>
              </Chip>
            ))}
          </div>
        )}
      </Bloque>

      {categoria.protegida ? (
        <p className="campo-ayuda">
          “{categoria.nombre}” no se puede quitar: es donde van los movimientos que no entran en otra categoría.
        </p>
      ) : (
        <QuitarOpcion
          texto="Quitar categoría"
          que={{ nombre: 'la categoría', femenino: true, conFijos: true }}
          contar={() => contarUsos(uid, 'categoriaId', categoria.id)}
          onQuitar={quitar}
        />
      )}
    </div>
  )
}

// Una subcategoría abierta: renombrar o quitar.
function EditarSub({ sub, onRenombrar, onQuitar, contar, onCancelar }) {
  const [nombre, setNombre] = useState(sub.nombre)
  const [error, setError] = useState('')

  function renombrar() {
    try {
      onRenombrar(nombre)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="crear-opcion">
      <div className="crear-opcion-fila">
        <input
          value={nombre}
          maxLength={NOMBRE_MAX}
          aria-label="Nombre de la subcategoría"
          onChange={(e) => setNombre(e.target.value)}
        />
        <button type="button" className="boton-chico" onClick={renombrar}>
          Guardar
        </button>
        <button type="button" className="boton-texto" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
      {error && <p className="error chico">{error}</p>}
      <QuitarOpcion
        texto="Quitar subcategoría"
        que={{ nombre: 'la subcategoría', femenino: true, conFijos: true }}
        contar={contar}
        onQuitar={onQuitar}
      />
    </div>
  )
}
