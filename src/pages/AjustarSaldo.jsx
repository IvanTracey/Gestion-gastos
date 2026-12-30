import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CargarSaldo from '../components/CargarSaldo.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useConexion } from '../hooks/useConexion.js'
import { formatearMoneda } from '../services/formato.js'
import { calcularAjuste, registrarAjustes, saltearPaso } from '../services/gastosService.js'

const conSigno = (monto, moneda) => `${monto > 0 ? '+' : '−'}${formatearMoneda(Math.abs(monto), moneda)}`

// La primera vez (`cargoSaldo: false`) es "¿Cuánta plata tenés hoy?": un solo paso.
// Ajustes → Ajustar saldo. Dos pasos: cargar el saldo real y confirmar la
// diferencia que se va a registrar. Solo con conexión: la diferencia se
// calcula contra el saldo del servidor.
export default function AjustarSaldo() {
  const { uid, mediosPago, perfil } = useDatos()
  const [primeraVez] = useState(perfil.cargoSaldo === false)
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
      const calculo = await calcularAjuste(uid, reales)
      if (primeraVez) {
        // No hay "lo que decía la app" para comparar: se guarda directo.
        await registrarAjustes(uid, calculo.diferencias, reales)
        mostrarAviso({ mensaje: 'Saldo cargado' })
        navegar('/')
        return
      }
      setPropuesta({ reales, ...calculo })
    } catch (e) {
      setError(mensajeError(e))
    }
    setOcupado(false)
  }

  function sinSaldo() {
    saltearPaso(uid, 'cargoSaldo').catch((e) => mostrarAviso({ mensaje: mensajeError(e), error: true }))
    mostrarAviso({ mensaje: 'Podés cargarlo cuando quieras en Ajustes → Ajustar saldo' })
    navegar('/')
  }

  async function confirmar() {
    setOcupado(true)
    setError('')
    try {
      await registrarAjustes(uid, propuesta.diferencias, propuesta.reales)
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
          <Link to={primeraVez ? '/' : '/ajustes'} className="volver">
            ‹ {primeraVez ? 'Inicio' : 'Ajustes'}
          </Link>
          <h1>{primeraVez ? '¿Cuánta plata tenés hoy?' : 'Ajustar saldo'}</h1>
        </div>
      </header>

      {!online && (
        <p className="aviso" role="status">
          Necesitás conexión para ajustar el saldo.
        </p>
      )}

      {/* El formulario queda montado (oculto) al ver la diferencia: "Volver" no borra lo cargado. */}
      <div hidden={propuesta !== null}>
        <p className="texto-suave intro-saldo">
          {primeraVez
            ? 'Mirá tu billetera y tus cuentas, y poné lo que ves ahora. No hace falta calcular nada a partir de tus gastos. Lo que debés en tarjetas no va.'
            : 'Cargá la plata que tenés realmente: efectivo y lo que hay en cuentas y billeteras. Lo que debés en tarjetas no va.'}
        </p>
        <CargarSaldo
          medios={mediosPago}
          onConfirmar={calcular}
          textoBoton={primeraVez ? 'Listo' : 'Ver la diferencia'}
          notaVacio={primeraVez ? 'Si no tenés dólares, dejalo vacío.' : 'La moneda que dejes vacía no se ajusta.'}
          ocupado={ocupado}
          deshabilitado={!online}
          error={propuesta === null ? error : ''}
        >
          {primeraVez && (
            <>
              <button type="button" className="boton-texto" onClick={() => navegar('/')}>
                Lo cargo después
              </button>
              <button type="button" className="boton-texto" onClick={sinSaldo}>
                Prefiero arrancar en $ 0
              </button>
            </>
          )}
        </CargarSaldo>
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
