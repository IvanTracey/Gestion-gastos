// "A pagar": tarjetas (paso 2 del MVP) y otros pendientes, ordenados por vencimiento.
export default function APagar() {
  return (
    <section>
      <header className="pantalla-header">
        <h1>A pagar</h1>
      </header>

      <h2 className="subtitulo">Tarjetas</h2>
      <p className="texto-suave">Cierre, vencimiento y total de cada tarjeta.</p>

      <h2 className="subtitulo">Otros pendientes</h2>
      <p className="texto-suave">Los gastos que cargaste como "no pagado" aparecen acá hasta que los marques.</p>
    </section>
  )
}
