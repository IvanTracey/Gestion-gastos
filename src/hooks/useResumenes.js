import { useEffect, useMemo, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { inicioDeMes, sumarMeses } from '../services/formato.js'
import { escucharMovimientos } from '../services/gastosService.js'
import { resumenesPendientes } from '../services/tarjetas.js'

// Movimientos de los últimos meses (compras con tarjeta y pagos de resumen) y
// los resúmenes que falta pagar, calculados a partir de ellos. Lo usan el
// Inicio (A pagar y el libre) y la Agenda (A pagar y Tarjetas).
// `hoy` tiene que ser estable (un useState en la pantalla).
export function useResumenes(hoy) {
  const { uid, mediosPago, periodos } = useDatos()
  const [movimientos, setMovimientos] = useState(null) // null = cargando

  useEffect(() => {
    if (!uid) return
    return escucharMovimientos(
      uid,
      { desde: sumarMeses(inicioDeMes(hoy), -5), hasta: sumarMeses(inicioDeMes(hoy), 1) },
      setMovimientos,
      (e) => console.error('No se pudieron cargar las compras con tarjeta', e),
    )
  }, [uid, hoy])

  const tarjetas = useMemo(() => mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado), [mediosPago])
  const resumenes = useMemo(
    () => (movimientos ? resumenesPendientes(tarjetas, periodos, movimientos, hoy) : []),
    [tarjetas, periodos, movimientos, hoy],
  )
  return { movimientos, tarjetas, resumenes }
}
