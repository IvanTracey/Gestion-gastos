import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { cargosARegistrar } from '../services/fijos.js'
import { formatearMoneda } from '../services/formato.js'
import { registrarCargos } from '../services/gastosService.js'
import { useHoy } from './useHoy.js'

// Fijos con tarjeta: registra los cargos que ya vencieron (el día que vencen,
// o la primera vez que se abre la app después) y avisa cuáles, para que el
// usuario sepa por qué cambió lo que tiene libre. Va en el Layout: corre en
// cualquier pantalla, cuando cambian los fijos o el día, y al recuperar la conexión.
//
// `conocidos` guarda (mientras la app está abierta) los cargos que ya se sabe
// que existen: así no se le pregunta al servidor por ellos cada vez.
export function useRegistrarCargos() {
  const { uid, cargando, fijos, mediosPago, periodos } = useDatos()
  const { mostrarAviso } = useAvisos()
  const navigate = useNavigate()
  const hoy = useHoy()
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const conocidos = useRef(new Set())
  const corriendo = useRef(false)
  const quedoPendiente = useRef(false) // cambió algo mientras se registraba: hay que volver a mirar
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    const prender = () => setEnLinea(true)
    const apagar = () => setEnLinea(false)
    window.addEventListener('online', prender)
    window.addEventListener('offline', apagar)
    return () => {
      window.removeEventListener('online', prender)
      window.removeEventListener('offline', apagar)
    }
  }, [])

  useEffect(() => {
    // Necesita conexión: pregunta al servidor si cada cargo ya existe.
    if (!uid || cargando || !enLinea) return
    if (corriendo.current) {
      quedoPendiente.current = true
      return
    }
    // Solo fijos que el servidor ya aceptó: hasta entonces, `creadoEn` (la hora del
    // servidor) está vacío. Si no, un fijo rechazado desaparecería dejando su cargo suelto.
    const confirmados = fijos.filter((f) => f.creadoEn)
    const cargos = cargosARegistrar(confirmados, mediosPago, periodos, hoy, conocidos.current)
    if (cargos.length === 0) return
    corriendo.current = true
    registrarCargos(uid, cargos)
      .then(({ nuevos, existentes }) => {
        for (const id of [...existentes, ...nuevos.map((c) => c.id)]) conocidos.current.add(id)
        if (nuevos.length === 0) return
        const nombre = (c) => c.datos.concepto || 'Un fijo'
        mostrarAviso({
          mensaje:
            nuevos.length === 1
              ? `Se cargó ${nombre(nuevos[0])} en la ${nuevos[0].medio.nombre} (${formatearMoneda(nuevos[0].datos.monto, nuevos[0].datos.moneda)})`
              : `Se cargaron ${nuevos.length} fijos en tus tarjetas: ${[...new Set(nuevos.map(nombre))].join(', ')}`,
          accion: { texto: 'Ver', alTocar: () => navigate('/movimientos') },
          duracion: 8000,
        })
      })
      .catch((e) => console.error('No se pudieron registrar los fijos con tarjeta', e))
      .finally(() => {
        corriendo.current = false
        if (quedoPendiente.current) {
          quedoPendiente.current = false
          setVuelta((v) => v + 1)
        }
      })
  }, [uid, cargando, enLinea, fijos, mediosPago, periodos, hoy, vuelta, mostrarAviso, navigate])
}
