import { useEffect, useState } from 'react'
import { mismoDia } from '../services/formato.js'

// La fecha de hoy, que se actualiza sola cuando cambia el día.
//
// Por qué hace falta: una PWA en el celular casi nunca se cierra; queda en
// segundo plano y al volver sigue la misma pantalla. Si "hoy" se toma una sola
// vez al abrirla, al día siguiente lo vencido y el "mes actual" quedan viejos.
//
// Cómo: revisa la fecha al volver a la app (visibilitychange) y programa un
// aviso para la medianoche. Solo cambia el valor si cambió el DÍA: así los
// listeners que dependen de `hoy` no se reinician por nada.
export function useHoy() {
  const [hoy, setHoy] = useState(() => new Date())

  useEffect(() => {
    const revisar = () => {
      const ahora = new Date()
      setHoy((antes) => (mismoDia(antes, ahora) ? antes : ahora))
    }
    // Medianoche + 1 segundo, por si el reloj del timer se adelanta un poco.
    const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1, 0, 0, 1)
    const timer = setTimeout(revisar, manana - Date.now())
    const alVolver = () => {
      if (document.visibilityState === 'visible') revisar()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [hoy])

  return hoy
}
