import { useContext } from 'react'
import { AvisosContext } from './avisosContext.js'

// const { mostrarAviso } = useAvisos()
// mostrarAviso({ mensaje, accion?: { texto, alTocar }, error?: true, duracion?: ms })
export function useAvisos() {
  const contexto = useContext(AvisosContext)
  if (!contexto) throw new Error('useAvisos tiene que usarse dentro de <AvisosProvider>')
  return contexto
}
