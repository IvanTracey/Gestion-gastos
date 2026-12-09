import { createContext } from 'react'

// Un "contexto" de React comparte un dato con todos los componentes sin
// pasarlo de padre a hijo uno por uno. Acá compartimos quién está logueado.
// Vive en su propio archivo para que la recarga en caliente de Vite funcione
// bien con AuthProvider (los archivos .jsx deberían exportar solo componentes).
export const AuthContext = createContext(null)
