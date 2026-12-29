import { useState } from 'react'
import { Link } from 'react-router-dom'
import CampoContrasena from '../components/CampoContrasena.jsx'
import { useAuth } from '../context/useAuth.js'
import { useAvisos } from '../context/useAvisos.js'
import { mensajeDeError, registrar } from '../services/authService.js'

const LARGO_MINIMO = 8

export default function Registro() {
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const { refrescarUsuario } = useAuth()
  const { mostrarAviso } = useAvisos()

  async function alEnviar(e) {
    e.preventDefault()
    // Cierra el teclado del celular: la siguiente pantalla (bienvenida) no lo necesita.
    document.activeElement?.blur()
    setError('')

    // Validamos antes de llamar a Firebase: respuesta inmediata y mensajes claros.
    if (!nombre.trim()) return setError('Ingresá cómo querés que te llamemos.')
    if (contrasena.length < LARGO_MINIMO) {
      return setError(`La contraseña tiene que tener al menos ${LARGO_MINIMO} caracteres.`)
    }

    setEnviando(true)
    try {
      await registrar({ nombre: nombre.trim(), email: email.trim(), contrasena })
      refrescarUsuario() // para que el nombre aparezca enseguida
      // El aviso vive arriba de las rutas, así se sigue viendo después de pasar al inicio.
      mostrarAviso({
        mensaje: `¡Listo, ${nombre.trim()}! Tu cuenta se creó. Te mandamos un mail para verificarla.`,
        duracion: 7000,
      })
      // La redirección al inicio la hace SoloInvitados al detectar la sesión.
    } catch (err) {
      setError(mensajeDeError(err))
      setEnviando(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={alEnviar} noValidate>
      <div className="auth-cuerpo">
        <h1>Crear cuenta</h1>

        <div className="campo">
          <label htmlFor="nombre">Nombre</label>
          <input
            id="nombre"
            autoComplete="given-name"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={40}
            required
          />
          <span className="campo-ayuda">Es el nombre que vas a ver en la app.</span>
        </div>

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

        <CampoContrasena
          valor={contrasena}
          onCambiar={setContrasena}
          autoComplete="new-password"
          ayuda={`Al menos ${LARGO_MINIMO} caracteres.`}
        />
      </div>
      <div className="auth-pie">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="boton-primario" disabled={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
        <p className="texto-suave">
          ¿Ya tenés cuenta?{' '}
          <Link to="/ingresar" className="enlace">
            Iniciá sesión
          </Link>
        </p>
      </div>
    </form>
  )
}
