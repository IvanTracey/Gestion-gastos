import { useCallback, useEffect, useState } from 'react'
import { db } from '../firebase/config.js'
import {
  escucharCategorias,
  escucharMediosPago,
  escucharUsuario,
  inicializarCuenta,
} from '../services/gastosService.js'
import { DatosContext } from './datosContext.js'
import { useAuth } from './useAuth.js'

// Escucha en vivo las categorías, los medios de pago y el documento del
// usuario. Así el formulario de carga abre al instante (los datos ya están en
// memoria) y cualquier cambio, incluso desde otro dispositivo, se ve enseguida.
export function DatosProvider({ children }) {
  const { usuario } = useAuth()
  const uid = usuario?.uid
  const [categorias, setCategorias] = useState(null) // null = todavía cargando
  const [mediosPago, setMediosPago] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [error, setError] = useState('')
  // Cambiar este número vuelve a ejecutar el efecto de abajo: así se reintenta.
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (!uid || !db) return

    // La primera vez crea las categorías sugeridas y "Efectivo".
    // Si falla (por ejemplo, sin conexión), se reintenta la próxima vez que se abra la app.
    inicializarCuenta(uid).catch((e) => console.error('No se pudieron crear los datos iniciales', e))

    const alFallar = (e) => {
      console.error(e)
      setError('No se pudieron cargar tus datos. Revisá tu conexión.')
    }
    const desuscribir = [
      escucharCategorias(uid, setCategorias, alFallar),
      escucharMediosPago(uid, setMediosPago, alFallar),
      escucharUsuario(uid, setPerfil, alFallar),
    ]
    // Al salir (cerrar sesión), dejamos de escuchar las tres cosas.
    return () => desuscribir.forEach((fn) => fn())
  }, [uid, intento])

  // Vuelve a pedir todo desde cero (por ejemplo, después de un error de conexión).
  const reintentar = useCallback(() => {
    setCategorias(null)
    setMediosPago(null)
    setPerfil(null)
    setError('')
    setIntento((n) => n + 1)
  }, [])

  const valor = {
    uid,
    categorias: categorias ?? [],
    mediosPago: mediosPago ?? [],
    perfil: perfil ?? {},
    cargando: categorias === null || mediosPago === null || perfil === null,
    error,
    reintentar,
  }

  return <DatosContext.Provider value={valor}>{children}</DatosContext.Provider>
}
