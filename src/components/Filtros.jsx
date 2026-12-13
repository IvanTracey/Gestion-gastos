import { mediosDisponibles, ordenarCategorias } from '../services/opciones.js'
import { Bloque, Chip } from './Opciones.jsx'

const TIPOS = [
  { valor: null, texto: 'Todos' },
  { valor: 'gasto', texto: 'Gastos' },
  { valor: 'ingreso', texto: 'Ingresos' },
  { valor: 'agendado', texto: 'Agendados' },
]

// Panel de filtros de Movimientos. Los cambios se aplican al instante: la
// lista de atrás se actualiza mientras elegís. Tocar un filtro elegido lo quita.
// `filtros` = { tipo, categoriaId, medioPagoId }; `onCambiar(clave, valor)`.
export default function Filtros({ filtros, onCambiar, onLimpiar, onListo, categorias, mediosPago }) {
  // Si se filtra por gastos o ingresos, solo se ofrecen las categorías de ese tipo.
  const tiposCategoria = filtros.tipo === 'gasto' || filtros.tipo === 'ingreso' ? [filtros.tipo] : ['gasto', 'ingreso']
  // Al final, las archivadas: ya no se usan para cargar, pero sus movimientos
  // viejos se tienen que poder filtrar.
  const cats = [
    ...tiposCategoria.flatMap((t) => ordenarCategorias(categorias, t)),
    ...categorias.filter((c) => c.archivada && tiposCategoria.includes(c.tipo)),
  ]
  // 'gasto' devuelve todos los medios activos (incluidas las tarjetas); después, los archivados.
  const medios = [
    ...mediosDisponibles(mediosPago, filtros.tipo === 'ingreso' ? 'ingreso' : 'gasto'),
    ...mediosPago.filter((m) => m.archivado),
  ]
  const alternar = (clave, valor) => onCambiar(clave, filtros[clave] === valor ? null : valor)

  return (
    <div className="form-carga">
      <Bloque titulo="Tipo">
        <div className="chips">
          {TIPOS.map((t) => (
            <Chip key={t.texto} activo={filtros.tipo === t.valor} onClick={() => onCambiar('tipo', t.valor)}>
              {t.texto}
            </Chip>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="Categoría">
        <div className="chips">
          {cats.map((c) => (
            <Chip
              key={c.id}
              color={c.color}
              activo={filtros.categoriaId === c.id}
              onClick={() => alternar('categoriaId', c.id)}
            >
              {c.nombre}
              {c.archivada && <span className="chip-detalle">archivada</span>}
            </Chip>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="Medio de pago">
        <div className="chips">
          {medios.map((m) => (
            <Chip key={m.id} activo={filtros.medioPagoId === m.id} onClick={() => alternar('medioPagoId', m.id)}>
              {m.nombre}
              {m.tipo === 'credito' && <span className="chip-detalle">crédito</span>}
              {m.archivado && <span className="chip-detalle">archivado</span>}
            </Chip>
          ))}
        </div>
      </Bloque>

      <div className="grilla-2">
        <button type="button" className="boton-secundario" onClick={onLimpiar}>
          Quitar filtros
        </button>
        <button type="button" className="boton-primario" onClick={onListo}>
          Ver resultados
        </button>
      </div>
    </div>
  )
}
