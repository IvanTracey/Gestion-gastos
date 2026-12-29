import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import AvisoVersion from './AvisoVersion.jsx'
import BottomNav from './BottomNav.jsx'
import { faltanFechasTarjeta } from '../services/tarjetas.js'
import BottomSheet from './BottomSheet.jsx'
import FormularioMovimiento from './FormularioMovimiento.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import Bienvenida from '../pages/Bienvenida.jsx'
import ElegirCategorias from '../pages/ElegirCategorias.jsx'
import ElegirMedios from '../pages/ElegirMedios.jsx'
import SaldoInicial from '../pages/SaldoInicial.jsx'
import { firebaseConfigurado } from '../firebase/config.js'
import { useRegistrarCargos } from '../hooks/useRegistrarCargos.js'
import { deshacerCompra, deshacerFijo, deshacerMovimiento, deshacerPagoFijo } from '../services/gastosService.js'

const TEXTO_GUARDADO = {
  gasto: { pagado: 'Gasto guardado', pendiente: 'Pago agendado' },
  ingreso: { pagado: 'Ingreso guardado', pendiente: 'Cobro agendado' },
}

// Estructura común a todas las pantallas.
// <Outlet /> es el "hueco" donde React Router dibuja la pantalla activa.
export default function Layout() {
  const { uid, cargando, error, reintentar, perfil, mediosPago, periodos } = useDatos()
  // null = panel cerrado; si no, cómo se prepara el formulario ({} = como siempre).
  const [carga, setCarga] = useState(null)
  const [empezo, setEmpezo] = useState(false) // ya pasó la bienvenida
  const { mostrarAviso } = useAvisos()
  // Fijos con tarjeta: el día que vencen se registran solos en su resumen.
  useRegistrarCargos()

  // useCallback mantiene la misma función entre renders, así el efecto de
  // BottomSheet no se vuelve a ejecutar sin necesidad.
  const cerrarCarga = useCallback(() => setCarga(null), [])

  // El formulario ya guardó en el celular: cerramos el panel y ofrecemos deshacer.
  // `ids` y `cuotas`: una compra en cuotas (PR #20); "Deshacer" borra todas.
  // `fijo`: se creó un gasto o ingreso fijo; "Deshacer" lo borra (y vuelve lo agendado que reemplazó).
  // `deFijo`: el pago de un fijo cargado con "+"; "Deshacer" también vuelve su monto como estaba.
  function alGuardar({ id, ids, cuotas, tipo, estado, categoriaId, listo, fijo, deFijo }) {
    setCarga(null)
    const falla = (e) => mostrarAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true })
    if (fijo) {
      mostrarAviso({
        mensaje: `${tipo === 'gasto' ? 'Gasto' : 'Ingreso'} fijo guardado: lo vas a ver en la Agenda`,
        accion: {
          texto: 'Deshacer',
          alTocar: () => {
            deshacerFijo(uid, fijo).catch(falla)
            mostrarAviso({ mensaje: 'Listo, no se guardó.' })
          },
        },
      })
      listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
      return
    }
    if (deFijo?.montosAntes) {
      mostrarAviso({
        mensaje: TEXTO_GUARDADO[tipo][estado],
        accion: {
          texto: 'Deshacer',
          alTocar: () => {
            deshacerPagoFijo(uid, {
              ids: [id],
              fijo: { id: deFijo.fijo.id, categoriaId },
              montosAntes: deFijo.montosAntes,
            }).catch(falla)
            mostrarAviso({ mensaje: 'Listo, no se guardó.' })
          },
        },
      })
      listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
      return
    }
    mostrarAviso({
      mensaje: ids ? `Compra en ${cuotas} cuotas guardada` : TEXTO_GUARDADO[tipo][estado],
      accion: {
        texto: 'Deshacer',
        alTocar: () => {
          ;(ids ? deshacerCompra(uid, ids, categoriaId) : deshacerMovimiento(uid, id, categoriaId)).catch((e) =>
            mostrarAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true }),
          )
          mostrarAviso({ mensaje: 'Listo, no se guardó.' })
        },
      },
    })
    // Si el servidor lo rechaza (raro: las reglas validan lo mismo que la app), avisamos.
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  // Cuenta nueva: antes de usar la app pasa por la bienvenida, un paso por vez.
  // Las cuentas viejas no tienen estos campos (undefined) y no ven las pantallas.
  const bienvenida =
    perfil.eligioCategorias === false && !empezo ? (
      <Bienvenida onEmpezar={() => setEmpezo(true)} />
    ) : perfil.eligioCategorias === false ? (
      <ElegirCategorias />
    ) : perfil.eligioMedios === false ? (
      <ElegirMedios />
    ) : perfil.cargoSaldo === false ? (
      <SaldoInicial />
    ) : null
  if (bienvenida) {
    return (
      <div className="app">
        <main className="contenido">{bienvenida}</main>
      </div>
    )
  }

  return (
    <div className="app">
      <main className="contenido">
        {!firebaseConfigurado && (
          <p className="aviso" role="status">
            Falta configurar Firebase: copiá .env.example como .env y completalo.
          </p>
        )}
        {error && (
          <p className="aviso" role="alert">
            {error}
          </p>
        )}
        {/* Las pantallas pueden abrir el formulario preparado (useOutletContext). */}
        <Outlet context={{ abrirCarga: setCarga }} />
      </main>

      <AvisoVersion />
      <BottomNav
        onAgregar={() => setCarga({})}
        alertaAgenda={mediosPago.some((m) => !m.archivado && faltanFechasTarjeta(m, periodos))}
      />

      <BottomSheet abierto={carga !== null} onCerrar={cerrarCarga} titulo="Nuevo movimiento">
        {/* Si la carga falló, lo decimos acá: si no, el panel quedaría en "Cargando…" para siempre. */}
        {error ? (
          <div className="sheet-error" role="alert">
            <p className="error">{error}</p>
            <button type="button" className="boton-secundario" onClick={reintentar}>
              Reintentar
            </button>
          </div>
        ) : cargando ? (
          <p className="texto-suave">Cargando tus categorías…</p>
        ) : (
          <FormularioMovimiento onGuardado={alGuardar} preset={carga ?? {}} />
        )}
      </BottomSheet>
    </div>
  )
}
