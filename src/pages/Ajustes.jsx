import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useDatos } from '../context/useDatos.js'
import { DIAS_RECORDATORIO, diasDesdeCopia } from '../services/exportar.js'
import { cerrarSesion, mensajeDeError } from '../services/authService.js'
import { VERSION_APP } from '../services/version.js'

// Ajustes: categorías, medios de pago, ajuste de saldo y cuenta del usuario.
// Las opciones con `ruta` ya tienen pantalla; las demás llegan más adelante.
const opciones = [
  {
    titulo: 'Categorías',
    detalle: 'De gastos y de ingresos: elegí, renombrá o quitá, con sus subcategorías',
    ruta: '/ajustes/categorias',
  },
  {
    titulo: 'Gastos e ingresos fijos',
    detalle: 'Los que se repiten: editar, pausar o terminar, y cómo cambió el monto',
    ruta: '/ajustes/fijos',
  },
  { titulo: 'Medios de pago', detalle: 'Efectivo, dinero en cuenta o crédito', ruta: '/ajustes/medios' },
  {
    titulo: 'Ajustar saldo',
    detalle: 'Si el disponible no coincide con lo que tenés, cargá tu saldo real y registramos la diferencia',
    ruta: '/ajustes/saldo',
  },
  {
    titulo: 'Descargar mis datos',
    detalle: 'Excel con resumen por mes, por categoría y todos tus movimientos',
    ruta: '/ajustes/descargar',
  },
  {
    titulo: 'Cómo usar la app',
    detalle: 'Cómo cargar cada gasto, qué fecha va y consejos',
    ruta: '/ajustes/ayuda',
  },
]

export default function Ajustes() {
  const { usuario } = useAuth()
  const { perfil } = useDatos()
  const dias = diasDesdeCopia(perfil?.ultimaCopia)
  const recordarCopia = dias !== null && dias > DIAS_RECORDATORIO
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
                {op.ruta === '/ajustes/descargar' && recordarCopia && (
                  <span className="chico alerta">! Tu última copia completa fue hace {dias} días</span>
                )}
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
      <button type="button" className="boton-secundario" onClick={salir}>
        Cerrar sesión
      </button>
      <Link to="/ajustes/eliminar-cuenta" className="boton-secundario peligro">
        Eliminar mi cuenta
      </Link>
      <p className="texto-suave chico centrado">Versión {VERSION_APP}</p>
    </section>
  )
}
