import { useCallback } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { claveDia } from '../services/fijos.js'
import {
  borrarCompra,
  borrarMovimiento,
  dejarDeRepetir as terminarDesde,
  omitirVencimientos,
  restaurarCompra,
  restaurarMovimiento,
  SIN_CONEXION_CUOTAS,
} from '../services/gastosService.js'

// Borra un movimiento (escritura optimista) y ofrece "Deshacer" en el aviso.
// Lo usan Movimientos y la Agenda, así se comporta igual en los dos lugares.
// `dejarDeRepetir` (la ficha de un fijo): además termina el fijo desde el
// vencimiento que pagaba ese movimiento ("Borrar y dejar de repetir").
export function useBorrarMovimiento() {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  return useCallback(
    (mov, { dejarDeRepetir = null, omitir = null } = {}) => {
      const falla = (verbo) => (e) => mostrarAviso({ mensaje: `No se pudo ${verbo}: ${e.message}`, error: true })
      // Una cuota (PR #20): se borra la compra entera, y "Deshacer" la recupera entera.
      if (mov.compra) {
        // Hay que leer todas las cuotas del servidor: sin conexión, ni lo intentamos.
        if (!navigator.onLine) {
          mostrarAviso({ mensaje: SIN_CONEXION_CUOTAS, error: true })
          return
        }
        const borradas = borrarCompra(uid, mov.compra.id)
        borradas.catch((e) => mostrarAviso({ mensaje: `No se pudo borrar: ${e.message}`, error: true }))
        mostrarAviso({
          mensaje: `Compra en ${mov.compra.cuotas} cuotas borrada`,
          accion: {
            texto: 'Deshacer',
            alTocar: () => {
              borradas
                .then((cuotas) => restaurarCompra(uid, cuotas))
                .catch((e) => mostrarAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true }))
              mostrarAviso({ mensaje: 'Listo, la recuperamos.' })
            },
          },
        })
        return
      }
      borrarMovimiento(uid, mov.id, mov.categoriaId).catch((e) =>
        mostrarAviso({ mensaje: `No se pudo borrar: ${e.message}`, error: true }),
      )
      // El cargo de un fijo con tarjeta: además se anota "este mes no", si no se
      // volvería a registrar solo la próxima vez que se abra la app.
      if (omitir) {
        const claves = [claveDia(mov.fijo.fecha)]
        omitirVencimientos(uid, omitir.id, claves).catch(falla('guardar'))
        mostrarAviso({
          mensaje: 'Cargo borrado: ese no se vuelve a cargar',
          accion: {
            texto: 'Deshacer',
            alTocar: () => {
              restaurarMovimiento(uid, mov).catch(falla('deshacer'))
              omitirVencimientos(uid, omitir.id, claves, true).catch(falla('deshacer'))
              mostrarAviso({ mensaje: 'Listo, lo recuperamos.' })
            },
          },
        })
        return
      }
      if (dejarDeRepetir) {
        // Termina el día anterior a ese vencimiento (si era el primero, se borra la ficha).
        const vto = mov.fijo.fecha
        const termino = terminarDesde(uid, dejarDeRepetir, vto)
        termino.listo.catch(falla('guardar'))
        mostrarAviso({
          mensaje: `Borrado: deja de repetirse desde el ${vto.getDate()}/${vto.getMonth() + 1}`,
          accion: {
            texto: 'Deshacer',
            alTocar: () => {
              restaurarMovimiento(uid, mov).catch(falla('deshacer'))
              termino.deshacer().catch(falla('deshacer'))
              mostrarAviso({ mensaje: 'Listo, lo recuperamos.' })
            },
          },
        })
        return
      }
      mostrarAviso({
        mensaje:
          mov.tipo === 'ajuste'
            ? 'Ajuste borrado'
            : mov.estado === 'pendiente'
              ? 'Agendado borrado'
              : 'Movimiento borrado',
        accion: {
          texto: 'Deshacer',
          alTocar: () => {
            restaurarMovimiento(uid, mov).catch((e) =>
              mostrarAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true }),
            )
            mostrarAviso({ mensaje: 'Listo, lo recuperamos.' })
          },
        },
      })
    },
    [uid, mostrarAviso],
  )
}
