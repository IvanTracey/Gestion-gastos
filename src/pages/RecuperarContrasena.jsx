import { useState } from 'react'
import { Link } from 'react-router-dom'
import { mensajeDeError, recuperarContrasena } from '../services/authService.js'

export default function RecuperarContrasena() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function alEnviar(e) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await recuperarContrasena(email.trim())
      setEnviado(true)
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false) // finally corre tanto si salió bien como si falló
    }
  }

  if (enviado) {
    return (
      <div className="auth-form">
        <div className="auth-cuerpo">
          <h1>Revisá tu email</h1>
          {/* No confirmamos si la cuenta existe: así nadie puede averiguar qué emails están registrados. */}
          <p className="texto-suave">
            Si hay una cuenta con {email}, te llega un mail con un enlace para elegir una contraseña nueva. Mirá también
            en spam.
          </p>
        </div>
        <div className="auth-pie">
          <Link to="/ingresar" className="boton-secundario">
            Volver a iniciar sesión
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form className="auth-form" onSubmit={alEnviar} noValidate>
      <div className="auth-cuerpo">
        <h1>Recuperar contraseña</h1>
        <p className="texto-suave">Te mandamos un enlace para elegir una contraseña nueva.</p>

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
      </div>
      <div className="auth-pie">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="boton-primario" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar enlace'}
        </button>

        <Link to="/ingresar" className="enlace">
          Volver a iniciar sesión
        </Link>
      </div>
    </form>
  )
}
