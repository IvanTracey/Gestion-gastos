import { useState } from 'react'
import { IconLapiz } from '../components/Icons.jsx'
import { Bloque, Segmentado } from '../components/Opciones.jsx'
import { useDatos } from '../context/useDatos.js'
import { elegirMediosIniciales, saltearPaso } from '../services/gastosService.js'
import { NOMBRE_MAX, planMediosIniciales } from '../services/opciones.js'
import { MEDIOS_INICIALES } from '../services/sugeridos.js'

// Grupos de la pantalla: el grupo define el tipo (lo que importa para el saldo).
const GRUPOS = [
  {
    titulo: 'Efectivo, débito y dinero en cuenta',
    tipos: ['efectivo', 'cuenta'],
    nota: 'Separarlos es solo informativo: en tus movimientos ves con qué pagaste cada cosa. El saldo es uno solo, la suma de todo; no se lleva por cuenta.',
  },
  { titulo: 'Tarjetas de crédito', tipos: ['credito'], nota: 'Las fechas del resumen las cargás después.' },
]

const inicial = () =>
  MEDIOS_INICIALES.map(({ id, datos }) => ({
    id,
    clave: id,
    nombre: datos.nombre,
    tipo: datos.tipo,
    marcado: id === 'efectivo',
  }))

// Una fila: tocarla la marca o desmarca; el lápiz permite cambiar el nombre.
function FilaMedio({ item, editando, onAlternar, onEditar, onNombre, onListo }) {
  if (editando) {
    return (
      <li className="fila-medio editando">
        <input
          autoFocus
          value={item.nombre}
          maxLength={NOMBRE_MAX}
          aria-label="Nombre del medio de pago"
          onChange={(e) => onNombre(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onListo()
            }
          }}
        />
        <button type="button" className="boton-texto" onClick={onListo}>
          Listo
        </button>
      </li>
    )
  }
  return (
    <li className="fila-medio">
      <button type="button" className="fila-medio-elegir" aria-pressed={item.marcado} onClick={onAlternar}>
        <span className={`marca ${item.marcado ? 'activa' : ''}`} aria-hidden="true">
          {item.marcado ? '✓' : ''}
        </span>
        <span>{item.nombre || 'Sin nombre'}</span>
      </button>
      <button
        type="button"
        className="boton-lapiz"
        aria-label={`Cambiar el nombre de ${item.nombre}`}
        onClick={onEditar}
      >
        <IconLapiz />
      </button>
    </li>
  )
}

// Primer ingreso, paso 3: "¿Con qué pagás?". Aparece después de "¿En qué
// gastás?" en cuentas nuevas. Se puede saltear (queda Efectivo).
export default function ElegirMedios() {
  const { uid } = useDatos()
  const [items, setItems] = useState(inicial)
  const [editando, setEditando] = useState(null) // clave de la fila que se renombra
  const [agregando, setAgregando] = useState(null) // { nombre, tipo } o null
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const cambiar = (clave, campos) =>
    setItems((lista) => lista.map((i) => (i.clave === clave ? { ...i, ...campos } : i)))

  function agregar() {
    const nombre = agregando.nombre.trim()
    if (!nombre) return setError('Escribí el nombre del medio de pago.')
    setError('')
    setItems((lista) => [
      ...lista,
      { id: null, clave: `propio-${Date.now()}`, nombre, tipo: agregando.tipo, marcado: true },
    ])
    setAgregando(null)
  }

  async function continuar() {
    setError('')
    let plan
    try {
      plan = planMediosIniciales(items)
    } catch (e) {
      return setError(e.message)
    }
    setOcupado(true)
    try {
      // Esperamos la confirmación: si falla, el usuario tiene que poder reintentar.
      await elegirMediosIniciales(uid, plan)
    } catch (e) {
      console.error(e)
      setError('No se pudo guardar. Revisá tu conexión y probá de nuevo.')
      setOcupado(false)
    }
  }

  async function despues() {
    setOcupado(true)
    try {
      await saltearPaso(uid, 'eligioMedios')
    } catch (e) {
      console.error(e)
      setError('No se pudo guardar. Revisá tu conexión y probá de nuevo.')
      setOcupado(false)
    }
  }

  return (
    <section className="pantalla-bienvenida">
      <header>
        <p className="etiqueta-suave">Paso 3 de 3</p>
        <h1>¿Con qué pagás?</h1>
        <p className="texto-suave">
          Separalos como quieras: cada cuenta, billetera o tarjeta por su lado. Tocá para elegir y usá el lápiz para
          cambiar el nombre.
        </p>
      </header>

      <div className="form-carga form-medios">
        {GRUPOS.map((g) => (
          <Bloque key={g.titulo} titulo={g.titulo} nota={g.nota}>
            <ul className="lista-medios">
              {items
                .filter((i) => g.tipos.includes(i.tipo))
                .map((i) => (
                  <FilaMedio
                    key={i.clave}
                    item={i}
                    editando={editando === i.clave}
                    onAlternar={() => cambiar(i.clave, { marcado: !i.marcado })}
                    onEditar={() => setEditando(i.clave)}
                    onNombre={(nombre) => cambiar(i.clave, { nombre })}
                    // Cambiarle el nombre es porque lo va a usar: queda marcado.
                    onListo={() => {
                      cambiar(i.clave, { marcado: true })
                      setEditando(null)
                    }}
                  />
                ))}
            </ul>
          </Bloque>
        ))}

        {agregando ? (
          <div className="agregar-medio">
            <input
              autoFocus
              placeholder="Nombre (ej.: Cuenta Galicia)"
              maxLength={NOMBRE_MAX}
              aria-label="Nombre del nuevo medio de pago"
              value={agregando.nombre}
              onChange={(e) => setAgregando({ ...agregando, nombre: e.target.value })}
            />
            <Segmentado
              etiqueta="Tipo"
              valor={agregando.tipo}
              onCambiar={(tipo) => setAgregando({ ...agregando, tipo })}
              opciones={[
                { valor: 'cuenta', texto: 'Dinero en cuenta' },
                { valor: 'credito', texto: 'Tarjeta de crédito' },
              ]}
            />
            <div className="grilla-2">
              <button type="button" className="boton-secundario" onClick={() => setAgregando(null)}>
                Cancelar
              </button>
              <button type="button" className="boton-secundario" onClick={agregar}>
                Agregar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="boton-texto alinear-izquierda"
            onClick={() => setAgregando({ nombre: '', tipo: 'cuenta' })}
          >
            + Agregar otro
          </button>
        )}

        <p className="campo-ayuda">Después podés agregar o cambiarlos en Ajustes → Medios de pago.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="boton-primario" disabled={ocupado} onClick={continuar}>
          {ocupado ? 'Guardando…' : 'Continuar'}
        </button>
        <button type="button" className="boton-texto" disabled={ocupado} onClick={despues}>
          Lo hago después
        </button>
      </div>
    </section>
  )
}
