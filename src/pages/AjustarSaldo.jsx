import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CargarSaldo from '../components/CargarSaldo.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { formatearMoneda } from '../services/formato.js'
import { calcularAjuste, registrarAjustes } from '../services/gastosService.js'

// ¿Hay internet? navigator.onLine avisa cuando cambia. No es infalible (puede
// decir "sí" con una red sin salida), por eso calcularAjuste también controla.
function useConexion() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const si = () => setOnline(true)
    const no = () => setOnline(false)
    window.addEventListener('online', si)
    window.addEventListener('offline', no)
    return () => {
      window.removeEventListener('online', si)
      window.removeEventListener('offline', no)
    }
  }, [])
  return online
}

const conSigno = (monto, moneda) => `${monto > 0 ? '+' : '−'}${formatearMoneda(Math.abs(monto), moneda)}`

// Ajustes → Ajustar saldo. Dos pasos: cargar el saldo real y confirmar la
// diferencia que se va a registrar. Solo con conexión: la diferencia se
// calcula contra el saldo del servidor.
export default function AjustarSaldo() {
  const { uid, mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  const navegar = useNavigate()
  const online = useConexion()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [propuesta, setPropuesta] = useState(null) // { reales, actuales, diferencias }

  function mensajeError(e) {
    console.error(e)
    return e.code === 'unavailable'
      ? 'Necesitás conexión para ajustar el saldo.'
      : e.message || 'Algo falló. Probá de nuevo.'
  }

  async function calcular(reales) {
    setOcupado(true)
    setError('')
    try {
      setPropuesta({ reales, ...(await calcularAjuste(uid, reales)) })
    } catch (e) {
      setError(mensajeError(e))
    }
    setOcupado(false)
  }

  async function confirmar() {
    setOcupado(true)
    setError('')
    try {
      await registrarAjustes(uid, propuesta.diferencias)
      mostrarAviso({ mensaje: 'Saldo ajustado' })
      navegar('/')
    } catch (e) {
      setError(mensajeError(e))
      setOcupado(false)
    }
  }

  const monedas = propuesta ? ['ARS', 'USD'].filter((m) => propuesta.reales[m] !== null) : []
  const hayCambios = propuesta && monedas.some((m) => propuesta.diferencias[m] !== 0)

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Ajustar saldo</h1>
        </div>
      </header>

      {!online && (
        <p className="aviso" role="status">
          Necesitás conexión para ajustar el saldo.
        </p>
      )}

      {/* El formulario queda montado (oculto) al ver la diferencia: "Volver" no borra lo cargado. */}
      <div hidden={propuesta !== null}>
        <p className="texto-suave">
          Cargá la plata que tenés realmente: efectivo y lo que hay en cuentas y billeteras. Lo que debés en tarjetas no
          va.
        </p>
        <CargarSaldo
          medios={mediosPago}
          onConfirmar={calcular}
          textoBoton="Ver la diferencia"
          notaVacio="La moneda que dejes vacía no se ajusta."
          ocupado={ocupado}
          deshabilitado={!online}
          error={propuesta === null ? error : ''}
        />
      </div>

      {propuesta !== null && (
        <div className="form-carga">
          <ul className="lista resumen-ajuste">
            {monedas.map((m) => (
              <li key={m} className="lista-item">
                <span>{m === 'USD' ? 'Dólares' : 'Pesos'}</span>
                <span className="texto-suave chico">
                  La app decía {formatearMoneda(propuesta.actuales[m], m)} · tenés{' '}
                  {formatearMoneda(propuesta.reales[m], m)}
                </span>
                <strong className={propuesta.diferencias[m] < 0 ? 'negativo' : 'positivo'}>
                  {propuesta.diferencias[m] === 0
                    ? 'Sin cambios'
                    : `Ajuste de ${conSigno(propuesta.diferencias[m], m)}`}
                </strong>
              </li>
            ))}
          </ul>
          {hayCambios ? (
            <p className="campo-ayuda">
              Se registra como “Ajuste de saldo” en Movimientos. No cuenta como gasto ni como ingreso. Si te
              equivocaste, lo podés borrar y ajustar de nuevo.
            </p>
          ) : (
            <p className="campo-ayuda">Tu saldo ya coincide: no hay nada que ajustar.</p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {hayCambios && (
            <button type="button" className="boton-primario" disabled={ocupado || !online} onClick={confirmar}>
              {ocupado ? 'Guardando…' : 'Confirmar ajuste'}
            </button>
          )}
          <button type="button" className="boton-secundario" disabled={ocupado} onClick={() => setPropuesta(null)}>
            Volver
          </button>
        </div>
      )}
    </section>
  )
}
