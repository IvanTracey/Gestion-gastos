// Cómo se muestra un movimiento en pantalla (textos y signo del monto).
// Funciones puras, probadas en presentacion.test.js.
import { formatearMoneda } from './formato.js'

// Textos que describen un movimiento, a partir de sus ids.
// Si la categoría o el medio ya no existen, lo decimos en vez de romper.
export function describir(mov, categoriasPorId, mediosPorId) {
  const categoria = categoriasPorId[mov.categoriaId]
  const subcategoria = categoria?.subcategorias?.find((s) => s.id === mov.subcategoriaId)
  const medio = mediosPorId[mov.medioPagoId]

  const nombreCategoria =
    mov.tipo === 'ajuste'
      ? 'Ajuste de saldo'
      : mov.tipo === 'pagoResumen'
        ? 'Pago de resumen'
        : (categoria?.nombre ?? 'Sin categoría')

  return {
    titulo: mov.concepto || subcategoria?.nombre || nombreCategoria,
    detalle: [mov.concepto || subcategoria ? nombreCategoria : null, mov.concepto ? subcategoria?.nombre : null, medio?.nombre]
      .filter(Boolean)
      .join(' · '),
    color: categoria?.color,
    categoria: nombreCategoria,
    subcategoria: subcategoria?.nombre,
    medio,
  }
}

// El ingreso y el ajuste positivo suman (+); el resto resta (−).
export function esPositivo(mov) {
  return mov.tipo === 'ingreso' || (mov.tipo === 'ajuste' && mov.monto > 0)
}

export function montoConSigno(mov) {
  return `${esPositivo(mov) ? '+' : '−'}${formatearMoneda(Math.abs(mov.monto), mov.moneda)}`
}
