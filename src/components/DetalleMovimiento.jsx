import ConfirmarBorrado from './ConfirmarBorrado.jsx'
import { etiquetaDia, fechaCorta } from '../services/formato.js'
import { NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import { describir, montoConSigno, textoEstado } from '../services/presentacion.js'

const NOMBRE_TIPO = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  ajuste: 'Ajuste de saldo',
  pagoResumen: 'Pago de resumen',
  descuento: 'Descuento o reintegro de la tarjeta',
}

// Detalle de un movimiento, dentro del panel que sube desde abajo.
// Borrar pide confirmación en dos pasos (sin ventanas del navegador).
// Si está pendiente, ofrece marcarlo como pagado (o cobrado). Los gastos e
// ingresos se pueden editar; los ajustes y pagos de resumen tienen su propio lugar.
export default function DetalleMovimiento({ mov, categoriasPorId, mediosPorId, onBorrar, onMarcarPagado, onEditar }) {
  const d = describir(mov, categoriasPorId, mediosPorId)

  const filas = [
    ['Tipo', NOMBRE_TIPO[mov.tipo]],
    // Un descuento sin categoría no tiene fila de categoría ("Descuento" sería repetir el tipo).
    [
      'Categoría',
      mov.tipo === 'descuento' && !mov.categoriaId
        ? null
        : d.subcategoria
          ? `${d.categoria} · ${d.subcategoria}`
          : d.categoria,
    ],
    ['Concepto', mov.concepto],
    [
      mov.tipo === 'ingreso' ? 'Entró en' : 'Medio de pago',
      d.medio ? `${d.medio.nombre} (${NOMBRES_TIPO_MEDIO[d.medio.tipo].toLowerCase()})` : null,
    ],
    // Un gasto se "paga" y un ingreso se "cobra"; el ajuste no tiene estado (fila omitida).
    ['Estado', textoEstado(mov)],
    [mov.estado === 'pendiente' ? 'Cargado' : 'Fecha', etiquetaDia(mov.fecha)],
    [mov.tipo === 'ingreso' ? 'Esperado' : 'Vence', mov.fechaVto ? fechaCorta(mov.fechaVto) : null],
  ].filter(([, valor]) => valor)

  return (
    <div className="detalle-mov">
      <p className="detalle-monto">{montoConSigno(mov)}</p>
      <dl className="detalle-datos">
        {filas.map(([etiqueta, valor]) => (
          <div key={etiqueta}>
            <dt>{etiqueta}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      {mov.estado === 'pendiente' && (
        <button type="button" className="boton-primario" onClick={() => onMarcarPagado(mov)}>
          {mov.tipo === 'ingreso' ? 'Marcar como cobrado' : 'Marcar como pagado'}
        </button>
      )}

      {(mov.tipo === 'gasto' || mov.tipo === 'ingreso') && (
        <button type="button" className="boton-secundario" onClick={() => onEditar(mov)}>
          Editar
        </button>
      )}

      <ConfirmarBorrado onBorrar={() => onBorrar(mov)} />
    </div>
  )
}
