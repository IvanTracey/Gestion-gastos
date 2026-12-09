import { useContext } from 'react'
import { AuthContext } from './authContext.js'

// Hook para leer la sesión desde cualquier componente:
//   const { usuario, cargando } = useAuth()
export function useAuth() {
  const contexto = useContext(AuthContext)
  if (!contexto) throw new Error('useAuth tiene que usarse dentro de <AuthProvider>')
  return contexto
}
