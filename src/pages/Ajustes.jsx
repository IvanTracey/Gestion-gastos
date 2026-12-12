import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { cerrarSesion, mensajeDeError } from '../services/authService.js'

// Ajustes: categorías, medios de pago, ajuste de saldo y cuenta del usuario.
// Las opciones con `ruta` ya tienen pantalla; las demás llegan más adelante.
const opciones = [
  {
    titulo: 'Categorías de gastos',
    detalle: 'Elegí, renombrá o quitá categorías y subcategorías',
    ruta: '/ajustes/categorias?tipo=gasto',
  },
  {
    titulo: 'Categorías de ingresos',
    detalle: 'Sueldo, ventas, reintegros...',
    ruta: '/ajustes/categorias?tipo=ingreso',
  },
  { titulo: 'Medios de pago', detalle: 'Efectivo, dinero en cuenta o crédito', ruta: '/ajustes/medios' },
  { titulo: 'Ajuste de saldo', detalle: 'Corregí tu saldo con el dinero que tenés realmente' },
  { titulo: 'Exportar a Excel', detalle: 'Descargá tus movimientos como respaldo' },
]

export default function Ajustes() {
  const { usuario } = useAuth()
  const [error, setError] = useState('')

  // cerrarSesion borra la copia local de los datos y recarga la app en el login.
  async function salir() {
    try {
      await cerrarSesion()
    } catch (err) {
      setError(mensajeDeError(err))
    }
  }

  return (
    <section>
      <header className="pantalla-header">
        <h1>Ajustes</h1>
      </header>

      <div className="tarjeta-dato">
        <span className="valor">{usuario?.nombre || 'Tu cuenta'}</span>
        <span className="etiqueta">{usuario?.email}</span>
      </div>

      <ul className="lista">
        {opciones.map((op) =>
          op.ruta ? (
            <li key={op.titulo}>
              <Link to={op.ruta} className="lista-item lista-enlace">
                <span>{op.titulo}</span>
                <span className="texto-suave chico">{op.detalle}</span>
              </Link>
            </li>
          ) : (
            <li key={op.titulo} className="lista-item deshabilitado">
              <span>{op.titulo}</span>
              <span className="texto-suave chico">{op.detalle} · próximamente</span>
            </li>
          ),
        )}
      </ul>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="boton-secundario peligro" onClick={salir}>
        Cerrar sesión
      </button>
    </section>
  )
}
