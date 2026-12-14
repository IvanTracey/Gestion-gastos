import { useCallback } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { borrarMovimiento, restaurarMovimiento } from '../services/gastosService.js'

// Borra un movimiento (escritura optimista) y ofrece "Deshacer" en el aviso.
// Lo usan Movimientos y la Agenda, así se comporta igual en los dos lugares.
export function useBorrarMovimiento() {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  return useCallback(
    (mov) => {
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
