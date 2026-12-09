import { useCallback, useEffect, useState } from 'react'
import { auth } from '../firebase/config.js'
import { escucharSesion } from '../services/authService.js'
import { AuthContext } from './authContext.js'

// Guardamos un objeto simple con lo que la app necesita, no el objeto
// completo de Firebase: así el resto de la app no depende de Firebase.
function aUsuario(user) {
  return user ? { uid: user.uid, email: user.email, nombre: user.displayName ?? '' } : null
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  // "cargando" evita que la app muestre el login un instante mientras
  // Firebase todavía está revisando si había una sesión guardada.
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    // Nos suscribimos al arrancar y nos desuscribimos al desmontar.
    const desuscribir = escucharSesion((user) => {
      setUsuario(aUsuario(user))
      setCargando(false)
    })
    return desuscribir
  }, [])

  // Después de cambiar el nombre, Firebase no vuelve a avisar: lo releemos a mano.
  const refrescarUsuario = useCallback(() => setUsuario(aUsuario(auth?.currentUser)), [])

  return <AuthContext.Provider value={{ usuario, cargando, refrescarUsuario }}>{children}</AuthContext.Provider>
}
