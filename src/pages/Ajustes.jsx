// Ajustes: categorías, medios de pago, ajuste de saldo y cuenta del usuario.
const opciones = [
  { titulo: 'Categorías de gastos', detalle: 'Agregá, renombrá o archivá categorías y subcategorías' },
  { titulo: 'Categorías de ingresos', detalle: 'Sueldo, ventas, reintegros...' },
  { titulo: 'Medios de pago', detalle: 'Efectivo, dinero en cuenta o crédito' },
  { titulo: 'Ajuste de saldo', detalle: 'Corregí tu saldo con el dinero que tenés realmente' },
  { titulo: 'Exportar a Excel', detalle: 'Descargá tus movimientos como respaldo' },
]

export default function Ajustes() {
  return (
    <section>
      <header className="pantalla-header">
        <h1>Ajustes</h1>
      </header>
      <ul className="lista">
        {opciones.map((op) => (
          <li key={op.titulo} className="lista-item">
            <span>{op.titulo}</span>
            <span className="texto-suave chico">{op.detalle}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
