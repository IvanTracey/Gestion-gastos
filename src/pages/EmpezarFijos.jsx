import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bloque, Chip, Interruptor } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useHoy } from '../hooks/useHoy.js'
import { FRECUENCIAS } from '../services/fijos.js'
import { fechaAInput, fechaDesdeInput, formatearEntradaMonto, parsearMonto } from '../services/formato.js'
import { crearFijo, marcarPasoListo } from '../services/gastosService.js'
import { gruposDeFijos } from '../services/guia.js'

let siguienteClave = 0

// "Poné la app al día" → Lo que se repite. Se eligen los fijos de una lista (sale
// de las categorías del usuario), se completa el monto y cuándo vence el próximo,
// y se guardan todos juntos. Lo que se guarda es un fijo común (ver crearFijo).
export default function EmpezarFijos() {
  const { uid, perfil, categorias, fijos, mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  const navegar = useNavigate()
  const hoyTexto = fechaAInput(useHoy())
  const [filas, setFilas] = useState([]) // los elegidos, todavía sin guardar
  const [errores, setErrores] = useState({}) // clave → texto
  const tarjetas = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)
  const grupos = gruposDeFijos(categorias, fijos)

  function cambiar(clave, campos) {
    setFilas((antes) => antes.map((f) => (f.clave === clave ? { ...f, ...campos } : f)))
    setErrores((antes) => ({ ...antes, [clave]: undefined }))
  }
  // Lo que ya viene elegido, en una línea: "Mensual · el monto cambia cada vez".
  const resumen = (f) =>
    [
      FRECUENCIAS.find((x) => x.valor === f.frecuencia)?.texto,
      f.aproximado ? 'el monto cambia cada vez' : 'siempre el mismo monto',
      f.tarjetaId && `con ${tarjetas.find((m) => m.id === f.tarjetaId)?.nombre}`,
    ]
      .filter(Boolean)
      .join(' · ')
  const quitar = (clave) => setFilas((antes) => antes.filter((f) => f.clave !== clave))
  const agregar = (categoria, sugerido = null) =>
    setFilas((antes) => [
      ...antes,
      {
        clave: ++siguienteClave,
        sugerido: sugerido?.nombre ?? null,
        categoriaId: categoria.id,
        tipo: categoria.tipo,
        subcategoriaId: sugerido?.subcategoriaId ?? null,
        nombre: sugerido?.nombre ?? '',
        aproximado: sugerido?.aproximado ?? false,
        frecuencia: sugerido?.frecuencia ?? 'mensual',
        monto: '',
        fecha: '',
        tarjetaId: null,
        detalle: !sugerido, // muestra frecuencia, tarjeta y si el monto cambia
      },
    ])

  function guardar(e) {
    e.preventDefault()
    const problemas = {}
    for (const f of filas) {
      if (!f.nombre.trim()) problemas[f.clave] = 'Poné un nombre.'
      else if (!(parsearMonto(f.monto) > 0)) problemas[f.clave] = 'Falta el monto. Si cambia, poné uno aproximado.'
      else if (!f.fecha) problemas[f.clave] = f.tipo === 'gasto' ? 'Falta cuándo vence.' : 'Falta cuándo lo cobrás.'
      else if (f.fecha < hoyTexto) problemas[f.clave] = 'Poné la fecha del próximo: hoy o más adelante.'
    }
    setErrores(problemas)
    if (Object.keys(problemas).length > 0) return
    const falla = (err) => mostrarAviso({ mensaje: `No se pudo guardar: ${err.message}`, error: true })
    for (const f of filas) {
      crearFijo(uid, {
        tipo: f.tipo,
        monto: parsearMonto(f.monto),
        moneda: 'ARS',
        concepto: f.nombre.trim(),
        categoriaId: f.categoriaId,
        subcategoriaId: f.subcategoriaId,
        aproximado: f.aproximado,
        frecuencia: f.frecuencia,
        desde: fechaDesdeInput(f.fecha),
        medioPagoId: f.tipo === 'gasto' ? f.tarjetaId : null,
      }).listo.catch(falla)
    }
    mostrarAviso({ mensaje: filas.length === 1 ? 'Guardado' : `${filas.length} guardados` })
    setFilas([])
  }

  function listo() {
    marcarPasoListo(uid, 'fijos').catch((e) =>
      mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }),
    )
    navegar(perfil.cargoSaldo === false ? '/ajustes/saldo' : '/')
  }

  const editor = (f) => (
    <div key={f.clave} className="fijo-nuevo">
      <div className="campo fijo-nuevo-titulo">
        <input
          aria-label="Nombre"
          placeholder="Nombre"
          value={f.nombre}
          maxLength={80}
          onChange={(e) => cambiar(f.clave, { nombre: e.target.value })}
        />
        <button type="button" className="boton-texto" onClick={() => quitar(f.clave)}>
          Quitar
        </button>
      </div>
      <div className="grilla-2">
        <label className="campo">
          <span>{f.aproximado ? 'Monto aproximado' : 'Monto'}</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="$ 0"
            value={f.monto}
            onChange={(e) => cambiar(f.clave, { monto: formatearEntradaMonto(e.target.value, f.monto) })}
          />
        </label>
        <label className="campo">
          <span>{f.tipo === 'gasto' ? 'Próximo vencimiento' : 'Próximo cobro'}</span>
          <input
            type="date"
            min={hoyTexto}
            value={f.fecha}
            onChange={(e) => cambiar(f.clave, { fecha: e.target.value })}
          />
        </label>
      </div>
      {f.detalle ? (
        <>
          <label className="campo">
            <span>¿Cada cuánto?</span>
            <select value={f.frecuencia} onChange={(e) => cambiar(f.clave, { frecuencia: e.target.value })}>
              {FRECUENCIAS.map((x) => (
                <option key={x.valor} value={x.valor}>
                  {x.texto}
                </option>
              ))}
            </select>
          </label>
          {f.tipo === 'gasto' && tarjetas.length > 0 && (
            <Bloque titulo="¿Se paga solo con una tarjeta de crédito?">
              <div className="chips">
                <Chip activo={!f.tarjetaId} onClick={() => cambiar(f.clave, { tarjetaId: null })}>
                  No
                </Chip>
                {tarjetas.map((m) => (
                  <Chip key={m.id} activo={f.tarjetaId === m.id} onClick={() => cambiar(f.clave, { tarjetaId: m.id })}>
                    {m.nombre}
                  </Chip>
                ))}
              </div>
            </Bloque>
          )}
          <Interruptor
            activo={f.aproximado}
            onCambiar={(aproximado) => cambiar(f.clave, { aproximado })}
            texto="El monto cambia cada vez"
          />
        </>
      ) : (
        <button type="button" className="fijo-nuevo-resumen" onClick={() => cambiar(f.clave, { detalle: true })}>
          {resumen(f)} · <span className="fijo-nuevo-cambiar">Cambiar</span>
        </button>
      )}
      {errores[f.clave] && (
        <p className="error" role="alert">
          {errores[f.clave]}
        </p>
      )}
    </div>
  )

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/" className="volver">
            ‹ Inicio
          </Link>
          <h1>Lo que se repite</h1>
        </div>
      </header>
      <p className="texto-suave">
        Te ayudamos a cargar los datos fijos que se repiten periódicamente. Tocá los que tengas y completá el monto y la
        fecha del <strong>próximo</strong>: después aparecen solos.
      </p>

      <form className="form-carga" onSubmit={guardar} noValidate>
        {grupos.map(({ categoria, sugeridos }) => (
          <Bloque key={categoria.id} titulo={categoria.nombre}>
            <div className="chips">
              {sugeridos.map((s) => {
                const fila = filas.find((f) => f.categoriaId === categoria.id && f.sugerido === s.nombre)
                return s.cargado && !fila ? (
                  <span key={s.nombre} className="chip cargado">
                    ✓ {s.nombre}
                  </span>
                ) : (
                  <Chip
                    key={s.nombre}
                    color={categoria.color}
                    activo={Boolean(fila)}
                    onClick={() => (fila ? quitar(fila.clave) : agregar(categoria, s))}
                  >
                    {s.nombre}
                  </Chip>
                )
              })}
              <Chip className="chip-nueva" onClick={() => agregar(categoria)}>
                + Otro
              </Chip>
            </div>
            {filas.filter((f) => f.categoriaId === categoria.id).map(editor)}
          </Bloque>
        ))}

        <div className="pie-paso">
          {filas.length > 0 ? (
            <button type="submit" className="boton-primario">
              {filas.length === 1 ? 'Guardar' : `Guardar los ${filas.length}`}
            </button>
          ) : (
            <button type="button" className="boton-primario" onClick={listo}>
              {fijos.length > 0 ? 'Listo, seguir' : 'No tengo, seguir'}
            </button>
          )}
          <Link to="/ajustes/fijos" className="boton-texto centrado">
            Ver o editar los que ya cargué ({fijos.length})
          </Link>
        </div>
      </form>
    </section>
  )
}
