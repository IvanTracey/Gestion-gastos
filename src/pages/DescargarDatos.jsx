import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IconCategorias, IconEscudo, IconLista, IconResumen } from '../components/Icons.jsx'
import { Segmentado } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useConexion } from '../hooks/useConexion.js'
import { armarHojas, DIAS_RECORDATORIO, diasDesdeCopia, periodoExportacion } from '../services/exportar.js'
import { nombreMes } from '../services/formato.js'
import { marcarCopiaCompleta, obtenerMovimientosParaExportar } from '../services/gastosService.js'

// Qué trae el archivo: una fila por hoja.
const HOJAS = [
  { Icono: IconResumen, titulo: 'Resumen', detalle: 'Ingresos, gastos y lo que te quedó, mes por mes' },
  { Icono: IconCategorias, titulo: 'Por categoría', detalle: 'En qué se fue la plata cada mes, lista para graficar' },
  {
    Icono: IconLista,
    titulo: 'Movimientos',
    detalle: 'El detalle de todo, para filtrar o guardar (con columnas para las cuotas y los fijos)',
  },
]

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

  const [hoy] = useState(() => new Date())
  const alcance = {
    mes: `${nombreMes(hoy)}`,
    anio: `De enero a hoy (${hoy.getFullYear()})`,
    todo: 'Todo desde que empezaste a usar la app',
  }[periodo]
  const estadoCopia = dias === null ? 'nunca' : dias > DIAS_RECORDATORIO ? 'vieja' : 'al-dia'
  const textoCopia = {
    nunca: 'Todavía no descargaste una copia completa.',
    vieja: `Tu última copia completa es del ${ultima?.toLocaleDateString('es-AR')} (hace ${dias} días).`,
    'al-dia': `Última copia completa: ${ultima?.toLocaleDateString('es-AR')}${
      dias > 0 ? ` (hace ${dias} ${dias === 1 ? 'día' : 'días'})` : ' (hoy)'
    }.`,
  }[estadoCopia]

  return (
    <section className="descargar">
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Descargar mis datos</h1>
        </div>
      </header>

      <h2 className="bloque-titulo">Período</h2>
      <Segmentado etiqueta="Período" valor={periodo} onCambiar={setPeriodo} opciones={PERIODOS} />
      <p className="campo-ayuda">{alcance}</p>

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
      <div className={`tarjeta-copia ${estadoCopia}`}>
        <span className="hoja-icono" aria-hidden="true">
          <IconEscudo />
        </span>
        <span className="hoja-texto">
          <strong>{estadoCopia === 'vieja' ? '! ' : ''}Copia de seguridad</strong>
          <span className="chico">{textoCopia}</span>
          <span className="texto-suave chico">
            Descargá “Todo” una vez por mes y guardalo en otro lado (Drive, por ejemplo).
          </span>
        </span>
      </div>

      <h2 className="bloque-titulo">Cómo se conforma el Excel</h2>
      <ul className="hojas">
        {HOJAS.map(({ Icono, titulo, detalle }) => (
          <li key={titulo} className="hoja">
            <span className="hoja-icono" aria-hidden="true">
              <Icono />
            </span>
            <span className="hoja-texto">
              <strong>{titulo}</strong>
              <span className="texto-suave chico">{detalle}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="campo-ayuda">Se abre en Excel, Google Sheets o el celular.</p>
    </section>
  )
}
