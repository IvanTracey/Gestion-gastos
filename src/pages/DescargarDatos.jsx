import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Segmentado } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useConexion } from '../hooks/useConexion.js'
import { armarHojas, diasDesdeCopia, periodoExportacion } from '../services/exportar.js'
import { marcarCopiaCompleta, obtenerMovimientosParaExportar } from '../services/gastosService.js'

const PERIODOS = [
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'anio', texto: 'Este año' },
  { valor: 'todo', texto: 'Todo' },
]

// Ajustes → Descargar mis datos: un Excel con Resumen, Por categoría y
// Movimientos. "Todo" es además la copia de seguridad: guardamos la fecha para
// recordarla cuando pase más de un mes.
export default function DescargarDatos() {
  const { uid, categorias, mediosPago, perfil } = useDatos()
  const { mostrarAviso } = useAvisos()
  const online = useConexion()
  const [periodo, setPeriodo] = useState('todo')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const dias = diasDesdeCopia(perfil?.ultimaCopia)
  const ultima = perfil?.ultimaCopia?.toDate?.() ?? perfil?.ultimaCopia

  async function descargar() {
    setOcupado(true)
    setError('')
    try {
      const { rango, archivo } = periodoExportacion(periodo)
      const movimientos = await obtenerMovimientosParaExportar(uid, rango)
      // La librería del Excel se descarga recién ahora: no pesa en el resto de la app.
      const { default: escribirExcel } = await import('write-excel-file/browser')
      await escribirExcel(armarHojas(movimientos, categorias, mediosPago), {
        fontFamily: 'Calibri',
        fontSize: 11,
      }).toFile(archivo)
      if (periodo === 'todo') marcarCopiaCompleta(uid).catch(console.error)
      mostrarAviso({ mensaje: `Listo: ${archivo}` })
    } catch (e) {
      console.error(e)
      setError(
        e.code === 'unavailable'
          ? 'Necesitás conexión para descargar: el archivo se arma con los datos del servidor.'
          : 'No se pudo armar el archivo. Probá de nuevo.',
      )
    }
    setOcupado(false)
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Descargar mis datos</h1>
        </div>
      </header>

      <div className="form-carga">
        <p className="texto-suave">
          Un Excel con tres hojas: <strong>Resumen</strong> (ingresos, gastos y diferencia por mes),{' '}
          <strong>Por categoría</strong> (en qué se fue la plata, mes a mes) y <strong>Movimientos</strong> (el detalle
          de todo). Se abre en Excel, Google Sheets o el celular.
        </p>

        <Segmentado etiqueta="Período" valor={periodo} onCambiar={setPeriodo} opciones={PERIODOS} />
        {periodo === 'todo' && (
          <p className="campo-ayuda">
            “Todo” es tu copia de seguridad: descargala una vez por mes y guardala (en Drive, por ejemplo).
          </p>
        )}

        {!online && (
          <p className="aviso" role="status">
            Necesitás conexión para descargar.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="boton-primario" disabled={ocupado || !online} onClick={descargar}>
          {ocupado ? 'Armando el archivo…' : 'Descargar Excel'}
        </button>
        <p className="campo-ayuda centrado">
          {dias === null
            ? 'Todavía no descargaste una copia completa.'
            : `Última copia completa: ${ultima.toLocaleDateString('es-AR')}${dias > 0 ? ` (hace ${dias} ${dias === 1 ? 'día' : 'días'})` : ''}.`}
        </p>
      </div>
    </section>
  )
}
