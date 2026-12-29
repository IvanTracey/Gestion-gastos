import { useEffect, useMemo, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { MESES_ATRAS, pendientesDeFijos } from '../services/fijos.js'
import { sumarMeses } from '../services/formato.js'
import { escucharMovimientosDeFijos } from '../services/gastosService.js'

// Los vencimientos de los fijos que faltan pagar o cobrar, calculados a partir
// de las fichas (ver fijos.js). Lo usan el Inicio, la Agenda y el formulario.
// `hoy` tiene que ser estable (useHoy en la pantalla). `activo` false no escucha
// nada (por ejemplo, el formulario cuando se edita un movimiento).
export function useFijos(hoy, { activo = true } = {}) {
  const { uid, fijos } = useDatos()
  const [movimientos, setMovimientos] = useState(null) // null = cargando
  const anio = hoy.getFullYear()
  const mes = hoy.getMonth()

  useEffect(() => {
    if (!uid || !activo) return
    // Los pagos que cubren vencimientos de los últimos MESES_ATRAS meses en adelante.
    const desde = sumarMeses(new Date(anio, mes, 1), -MESES_ATRAS)
    return escucharMovimientosDeFijos(uid, desde, setMovimientos, (e) => {
      console.error('No se pudieron cargar los pagos de los fijos', e)
      setMovimientos([])
    })
  }, [uid, anio, mes, activo])

  const pendientes = useMemo(
    () => (movimientos && fijos.length ? pendientesDeFijos(fijos, movimientos, hoy) : []),
    [fijos, movimientos, hoy],
  )
  return { pendientes, movimientos, cargando: activo && fijos.length > 0 && movimientos === null }
}
