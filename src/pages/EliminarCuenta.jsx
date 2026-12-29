import { useState } from 'react'
import { Link } from 'react-router-dom'
import CampoContrasena from '../components/CampoContrasena.jsx'
import { useAuth } from '../context/useAuth.js'
import { useConexion } from '../hooks/useConexion.js'
import { eliminarCuenta, mensajeDeError } from '../services/authService.js'

// Ajustes → Eliminar mi cuenta. No se puede deshacer, así que va en dos pasos:
// la contraseña y una última confirmación. Antes ofrece descargar los datos.
export default function EliminarCuenta() {
  const { usuario } = useAuth()
  const online = useConexion()
  const [contrasena, setContrasena] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState('')

  function continuar(e) {
    e.preventDefault()
    setError('')
    if (!contrasena) return setError('Ingresá tu contraseña.')
    setConfirmando(true)
  }

  async function eliminar() {
    setBorrando(true)
    setError('')
    try {
      await eliminarCuenta(contrasena) // si sale bien, recarga la app en el login
    } catch (err) {
      console.error(err)
      setError(
        err.code === 'unavailable'
          ? 'Se cortó la conexión y no se terminó de borrar. Probá de nuevo: sigue desde donde quedó.'
          : mensajeDeError(err),
      )
      setBorrando(false)
      setConfirmando(false)
    }
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Eliminar mi cuenta</h1>
        </div>
      </header>

      {!online && (
        <p className="aviso" role="status">
          Necesitás conexión para eliminar tu cuenta.
        </p>
      )}

      <p>
        Se borran para siempre la cuenta <strong>{usuario?.email}</strong> y todo lo que cargaste:
      </p>
      <ul className="lista-puntos">
        <li>Gastos, ingresos, cuotas y pagos de tarjetas</li>
        <li>Lo agendado y tus gastos e ingresos fijos</li>
        <li>Categorías, medios de pago y fechas de tus tarjetas</li>
      </ul>
      <p className="texto-suave">
        No se puede deshacer. Después podés crear una cuenta nueva con el mismo email y empezar de cero.
      </p>

      <Link to="/ajustes/descargar" className="boton-secundario acento">
        Descargar mis datos antes
      </Link>

      <form className="form-carga" onSubmit={continuar} noValidate>
        <CampoContrasena
          etiqueta="Tu contraseña"
          valor={contrasena}
          onCambiar={setContrasena}
          autoComplete="current-password"
          ayuda="La pedimos para asegurarnos de que sos vos."
        />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {!confirmando ? (
          <button type="submit" className="boton-secundario peligro" disabled={!online}>
            Eliminar mi cuenta
          </button>
        ) : (
          <div className="detalle-confirmar" role="alert">
            <p>¿Seguro? Se borra todo ahora y no hay forma de recuperarlo.</p>
            <div className="grilla-2">
              <button
                type="button"
                className="boton-secundario"
                disabled={borrando}
                onClick={() => setConfirmando(false)}
              >
                Cancelar
              </button>
              <button type="button" className="boton-peligro" disabled={borrando || !online} onClick={eliminar}>
                {borrando ? 'Borrando…' : 'Sí, borrar todo'}
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  )
}
