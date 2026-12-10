import { useCallback, useMemo, useState } from 'react'
import Toast from '../components/Toast.jsx'
import { AvisosContext } from './avisosContext.js'

// Guarda el aviso actual y lo dibuja. Se muestra uno a la vez: uno nuevo
// reemplaza al anterior.
export function AvisosProvider({ children }) {
  const [aviso, setAviso] = useState(null)

  // useCallback: la misma función en cada render, así los componentes que la
  // usan en un efecto no se vuelven a ejecutar sin necesidad.
  const mostrarAviso = useCallback((nuevo) => setAviso(nuevo), [])
  const cerrarAviso = useCallback(() => setAviso(null), [])
  const valor = useMemo(() => ({ mostrarAviso, cerrarAviso }), [mostrarAviso, cerrarAviso])

  return (
    <AvisosContext.Provider value={valor}>
      {children}
      <Toast aviso={aviso} onCerrar={cerrarAviso} />
    </AvisosContext.Provider>
  )
}
