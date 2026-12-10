import { createContext } from 'react'

// Avisos flotantes ("Gasto guardado · Deshacer", "¡Cuenta creada!").
// Viven arriba de todas las rutas: así un aviso sobrevive al cambio de
// pantalla (por ejemplo, del registro al inicio).
export const AvisosContext = createContext(null)
