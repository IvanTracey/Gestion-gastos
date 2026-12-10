import { createContext } from 'react'

// Datos del usuario que usan varias pantallas a la vez: categorías, medios de
// pago y su documento (últimos valores usados). Se cargan una sola vez al
// entrar y se mantienen actualizados en vivo (ver DatosProvider).
export const DatosContext = createContext(null)
