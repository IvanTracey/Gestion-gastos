import { useEffect, useMemo, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { escucharMovimientos } from '../services/gastosService.js'
import { rangoDeResumenes, resumenesPendientes } from '../services/tarjetas.js'
import { cargosFuturos } from '../services/fijos.js'

// Movimientos de los últimos meses (compras con tarjeta y pagos de resumen) y
// los resúmenes que falta pagar, calculados a partir de ellos. Lo usan el
// Inicio (A pagar y el libre) y la Agenda (A pagar y Tarjetas).
// `hoy` tiene que ser estable (useHoy en la pantalla). El listener depende
// solo del mes: cuando cambia el día no se reinicia, cuando cambia el mes sí.
// Qué meses lee: ver rangoDeResumenes (hasta el fin del mes siguiente).
// A lo leído le suma los cargos de los fijos con tarjeta que todavía no
// vencieron (`estimado: true`): así el resumen al que van a entrar ya los cuenta.
export function useResumenes(hoy) {
  const { uid, mediosPago, periodos, fijos } = useDatos()
  const [leidos, setMovimientos] = useState(null) // null = cargando
  const anio = hoy.getFullYear()
  const mes = hoy.getMonth()

  useEffect(() => {
    if (!uid) return
    return escucharMovimientos(uid, rangoDeResumenes(new Date(anio, mes, 1)), setMovimientos, (e) =>
      console.error('No se pudieron cargar las compras con tarjeta', e),
    )
  }, [uid, anio, mes])

  const movimientos = useMemo(
    () => (leidos ? [...leidos, ...cargosFuturos(fijos, hoy, rangoDeResumenes(new Date(anio, mes, 1)).hasta)] : null),
    [leidos, fijos, hoy, anio, mes],
  )

  const tarjetas = useMemo(() => mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado), [mediosPago])
  const resumenes = useMemo(
    () => (movimientos ? resumenesPendientes(tarjetas, periodos, movimientos, hoy) : []),
    [tarjetas, periodos, movimientos, hoy],
  )
  return { movimientos, tarjetas, resumenes }
}
