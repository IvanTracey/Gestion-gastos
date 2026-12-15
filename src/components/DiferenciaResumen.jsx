import { formatearMoneda } from '../services/formato.js'
import { Bloque, Chip } from './Opciones.jsx'

// Qué pudo pasar con la diferencia entre el resumen del banco (o lo pagado) y
// lo cargado en la app. Lo usan PagarResumen y ConfirmarResumen.
const SI_ES_MAS = [
  { valor: 'faltante', texto: 'Un gasto que no cargué' },
  { valor: 'cargos', texto: 'Impuestos y cargos de la tarjeta' },
  { valor: 'otros', texto: 'Otros' },
]
const SI_ES_MENOS = [
  { valor: 'descuento', texto: 'Me hicieron un descuento' },
  { valor: 'revisar', texto: 'Hay un gasto de más' },
]

// `dif` > 0: el banco (o lo pagado) dice más; < 0: dice menos.
// `eleccion`: { motivo, categoriaId, subcategoriaId, concepto }. `textos`: { mas, menos } para el título.
// `extraMenos`: opciones de más para cuando es menos (al pagar: "Pagué solo una parte").
// `ayudas`: textos de ayuda por motivo (los propios de cada pantalla).
export default function DiferenciaResumen({
  dif,
  moneda,
  eleccion,
  onCambiar,
  categoriasGasto,
  textos,
  extraMenos = [],
  ayudas = {},
}) {
  const cambiar = (campos) => onCambiar({ ...eleccion, ...campos })
  const opciones = dif > 0 ? SI_ES_MAS : [...extraMenos, ...SI_ES_MENOS]
  const motivo = eleccion?.motivo
  const plata = formatearMoneda(Math.abs(dif), moneda)
  const categoria = categoriasGasto.find((c) => c.id === eleccion?.categoriaId)
  const subcategorias = (categoria?.subcategorias ?? []).filter((x) => !x.archivada)

  return (
    <Bloque titulo={dif > 0 ? textos.mas(plata) : textos.menos(plata)}>
      <div className="chips">
        {opciones.map((op) => (
          <Chip
            key={op.valor}
            activo={motivo === op.valor}
            onClick={() => cambiar({ motivo: op.valor, categoriaId: null, subcategoriaId: null, concepto: '' })}
          >
            {op.texto}
          </Chip>
        ))}
      </div>

      {(motivo === 'faltante' || motivo === 'descuento') && (
        <>
          <span className="campo-ayuda">
            {motivo === 'faltante'
              ? '¿De qué categoría era?'
              : '¿En qué categoría? (opcional: si elegís una, baja lo gastado ahí)'}
          </span>
          <div className="chips">
            {categoriasGasto.slice(0, 8).map((c) => (
              <Chip
                key={c.id}
                activo={eleccion.categoriaId === c.id}
                // En el descuento la categoría es opcional: tocarla de nuevo la desmarca.
                onClick={() =>
                  cambiar({
                    categoriaId: motivo === 'descuento' && eleccion.categoriaId === c.id ? null : c.id,
                    subcategoriaId: null,
                  })
                }
              >
                {c.nombre}
              </Chip>
            ))}
          </div>
          {/* Subcategorías de la categoría elegida, si tiene (opcionales). */}
          {subcategorias.length > 0 && (
            <>
              <span className="campo-ayuda">Subcategoría (opcional)</span>
              <div className="chips">
                {subcategorias.map((sub) => (
                  <Chip
                    key={sub.id}
                    activo={eleccion.subcategoriaId === sub.id}
                    onClick={() => cambiar({ subcategoriaId: eleccion.subcategoriaId === sub.id ? null : sub.id })}
                  >
                    {sub.nombre}
                  </Chip>
                ))}
              </div>
            </>
          )}
          <label className="campo">
            <span>Concepto (opcional)</span>
            <input
              placeholder={motivo === 'descuento' ? 'Ej.: promo supermercado 20%' : 'Ej.: farmacia'}
              value={eleccion.concepto ?? ''}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => cambiar({ concepto: e.target.value })}
            />
          </label>
        </>
      )}
      {motivo === 'cargos' && (
        <p className="campo-ayuda">
          Se carga un gasto “Impuestos y cargos de tarjeta” por la diferencia (percepciones, mantenimiento, intereses).
        </p>
      )}
      {motivo === 'otros' && <p className="campo-ayuda">Se carga un gasto en “Otros” por la diferencia.</p>}
      {motivo === 'descuento' && (
        <p className="campo-ayuda">
          Se carga un descuento de {plata} en la tarjeta: el resumen baja y, si elegiste categoría, también lo gastado
          ahí.
        </p>
      )}
      {motivo && ayudas[motivo] && <p className="campo-ayuda">{ayudas[motivo]}</p>}
    </Bloque>
  )
}
