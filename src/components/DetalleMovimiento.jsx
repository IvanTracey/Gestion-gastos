import ConfirmarBorrado from './ConfirmarBorrado.jsx'
import { useDatos } from '../context/useDatos.js'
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
  // El pago de un fijo: su ficha (si todavía se repite a esa altura, se puede "dejar de repetir").
  const { fijos } = useDatos()
  const ficha = mov.fijo ? fijos.find((f) => f.id === mov.fijo.id) : null
  const sigueRepitiendo = ficha && (!ficha.hasta || ficha.hasta >= mov.fijo.fecha)
  const esCobro = mov.tipo === 'ingreso'
  // Un cargo que se registró solo (fijo con tarjeta): si se borra sin más, se volvería a registrar.
  const esCargo = Boolean(ficha?.medioPagoId) && ficha.medioPagoId === mov.medioPagoId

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
    ['Saldo', mov.yaEnSaldo ? 'No lo cambia: es de antes de cargarlo' : null],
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

      {/* El pago de un fijo: dos casos distintos. Borrar solo el pago (por ejemplo,
          se cargó mal) lo devuelve a la Agenda; "Borrar y dejar de repetir" además
          termina el fijo desde ese vencimiento (por ejemplo, se dio de baja). */}
      {mov.fijo ? (
        <>
          {esCargo ? (
            <ConfirmarBorrado
              texto="Borrar este cargo"
              aviso={`No se vuelve a cargar el del ${fechaCorta(mov.fijo.fecha)}; los próximos, sí.`}
              onBorrar={() => onBorrar(mov, { omitir: ficha })}
            />
          ) : (
            <ConfirmarBorrado
              texto={esCobro ? 'Borrar este cobro' : 'Borrar este pago'}
              aviso={`Vuelve a la Agenda como ${esCobro ? 'cobro' : 'pago'} pendiente del ${fechaCorta(mov.fijo.fecha)}.`}
              onBorrar={() => onBorrar(mov)}
            />
          )}
          {sigueRepitiendo && (
            <ConfirmarBorrado
              texto="Borrar y dejar de repetir"
              aviso={`Además deja de aparecer en la Agenda desde el ${fechaCorta(mov.fijo.fecha)}. Lo anterior queda como está.`}
              onBorrar={() => onBorrar(mov, { dejarDeRepetir: ficha })}
            />
          )}
        </>
      ) : (
        // Una cuota no se borra sola: se borra la compra entera.
        <ConfirmarBorrado
          texto={mov.compra ? `Borrar la compra (${mov.compra.cuotas} cuotas)` : undefined}
          onBorrar={() => onBorrar(mov)}
        />
      )}
    </div>
  )
}
