import { useState } from 'react'
import CargarSaldo from '../components/CargarSaldo.jsx'
import { useDatos } from '../context/useDatos.js'
import { calcularAjuste, registrarAjustes, saltearPaso } from '../services/gastosService.js'

// Primer ingreso, paso 3: "¿Cuánta plata tenés hoy?". Se guarda como ajuste
// de saldo (la diferencia contra lo que dice la app, que en una cuenta nueva
// es cero). Se puede saltear: después está Ajustes → Ajustar saldo.
export default function SaldoInicial() {
  const { uid, mediosPago } = useDatos()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function hacer(accion) {
    setOcupado(true)
    setError('')
    try {
      await accion()
    } catch (e) {
      console.error(e)
      setError(
        e.code === 'unavailable'
          ? 'Necesitás conexión para cargar el saldo. Probá de nuevo o cargalo después.'
          : e.message || 'No se pudo guardar. Probá de nuevo.',
      )
      setOcupado(false)
    }
  }

  const confirmar = (reales) =>
    hacer(async () => {
      const { diferencias } = await calcularAjuste(uid, reales)
      await registrarAjustes(uid, diferencias, { terminarBienvenida: true })
    })

  return (
    <section className="pantalla-bienvenida">
      <header>
        <p className="etiqueta-suave">Paso 3 de 3</p>
        <h1>¿Cuánta plata tenés hoy?</h1>
        <p className="texto-suave">
          Es la plata que tenés disponible para usar: sumá el efectivo y lo que tenés en cuentas y billeteras. Lo que
          debés en tarjetas no va.
        </p>
      </header>

      <CargarSaldo medios={mediosPago} onConfirmar={confirmar} textoBoton="Listo" ocupado={ocupado} error={error}>
        <button
          type="button"
          className="boton-texto"
          disabled={ocupado}
          onClick={() => hacer(() => saltearPaso(uid, 'cargoSaldo'))}
        >
          Lo cargo después
        </button>
      </CargarSaldo>
    </section>
  )
}
