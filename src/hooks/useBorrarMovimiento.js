import { useCallback } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import {
  borrarCompra,
  borrarMovimiento,
  restaurarCompra,
  restaurarMovimiento,
  SIN_CONEXION_CUOTAS,
} from '../services/gastosService.js'

// Borra un movimiento (escritura optimista) y ofrece "Deshacer" en el aviso.
// Lo usan Movimientos y la Agenda, así se comporta igual en los dos lugares.
export function useBorrarMovimiento() {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  return useCallback(
    (mov) => {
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
