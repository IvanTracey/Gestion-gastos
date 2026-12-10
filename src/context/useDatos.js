import { useContext } from 'react'
import { DatosContext } from './datosContext.js'

// Hook para leer categorías, medios de pago y perfil desde cualquier pantalla:
//   const { categorias, mediosPago, perfil, cargando } = useDatos()
export function useDatos() {
  const contexto = useContext(DatosContext)
  if (!contexto) throw new Error('useDatos tiene que usarse dentro de <DatosProvider>')
  return contexto
}
