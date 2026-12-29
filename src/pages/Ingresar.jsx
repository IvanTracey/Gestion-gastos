import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CampoContrasena from '../components/CampoContrasena.jsx'
import { iniciarSesion, mensajeDeError } from '../services/authService.js'

export default function Ingresar() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function alEnviar(e) {
    e.preventDefault() // evita que el formulario recargue la página
    setError('')
    setEnviando(true)
    try {
      await iniciarSesion({ email: email.trim(), contrasena })
      // No navegamos desde acá: al detectar la sesión, SoloInvitados nos lleva
      // a la pantalla que queríamos ver antes de que nos pidieran el login.
    } catch (err) {
      setError(mensajeDeError(err))
      setEnviando(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={alEnviar} noValidate>
      <div className="auth-cuerpo">
        <h1>Iniciar sesión</h1>
        {/* Llega desde "Eliminar mi cuenta" (ver eliminarCuenta). */}
        {params.get('cuenta') === 'eliminada' && (
          <p className="aviso-info" role="status">
            Tu cuenta y tus datos se eliminaron.
          </p>
        )}

        <div className="campo">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <CampoContrasena valor={contrasena} onCambiar={setContrasena} autoComplete="current-password" />

        <Link to="/recuperar" className="enlace">
          Olvidé mi contraseña
        </Link>
      </div>
      <div className="auth-pie">
        {/* role="alert" hace que los lectores de pantalla lean el error al aparecer */}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="boton-primario" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <p className="texto-suave">
          ¿No tenés cuenta?{' '}
          <Link to="/registro" className="enlace">
            Creá una aquí
          </Link>
        </p>
      </div>
    </form>
  )
}
