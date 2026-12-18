import ConfirmarBorrado from './ConfirmarBorrado.jsx'
import { etiquetaDia, fechaCorta, formatearMoneda } from '../services/formato.js'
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
    // Gasto o ingreso fijo: qué vencimiento cubre (si se borra, vuelve a la Agenda).
    ['Fijo', mov.fijo ? `Corresponde al vencimiento del ${fechaCorta(mov.fijo.fecha)}` : null],
    // Cuotas (PR #20): de qué compra es esta cuota.
    ['Cuota', mov.compra ? `${mov.compra.cuota} de ${mov.compra.cuotas}` : null],
    ['Total de la compra', mov.compra ? formatearMoneda(mov.compra.total, mov.moneda) : null],
    ['Fecha de compra', mov.compra ? fechaCorta(mov.compra.fecha) : null],
    [
      'Quedan',
      mov.compra && mov.compra.cuota < mov.compra.cuotas
        ? `${mov.compra.cuotas - mov.compra.cuota} cuotas después de esta`
        : null,
    ],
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
          {mov.compra ? `Editar la compra (${mov.compra.cuotas} cuotas)` : 'Editar'}
        </button>
      )}

      {/* Una cuota no se borra sola: se borra la compra entera. */}
      <ConfirmarBorrado
        texto={mov.compra ? `Borrar la compra (${mov.compra.cuotas} cuotas)` : undefined}
        onBorrar={() => onBorrar(mov)}
      />
    </div>
  )
}
