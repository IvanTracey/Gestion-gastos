import { useEffect, useState } from 'react'

// ¿Hay internet? navigator.onLine avisa cuando cambia. No es infalible (puede
// decir "sí" con una red sin salida), por eso calcularAjuste también controla.
export function useConexion() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const si = () => setOnline(true)
    const no = () => setOnline(false)
    window.addEventListener('online', si)
    window.addEventListener('offline', no)
    return () => {
      window.removeEventListener('online', si)
      window.removeEventListener('offline', no)
    }
  }, [])
  return online
}
