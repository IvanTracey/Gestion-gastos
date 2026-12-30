import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bloque, Chip, Interruptor } from '../components/Opciones.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useHoy } from '../hooks/useHoy.js'
import { FRECUENCIAS } from '../services/fijos.js'
import { fechaAInput, fechaDesdeInput, formatearEntradaMonto, parsearMonto } from '../services/formato.js'
import { crearFijo, marcarPasoListo } from '../services/gastosService.js'
import { seccionesDeFijos } from '../services/guia.js'

// Al abrir una opción, que se vea entera (también si quedó cerca del borde).
const mostrarEntero = (nodo) => nodo?.scrollIntoView({ block: 'center', behavior: 'smooth' })

// "Poné la app al día" → Lo que se repite. Se ofrecen las subcategorías que eligió
// el usuario. Se abre una por vez, se completa y se guarda ahí mismo: la opción
// queda pintada con ✓ y el formulario se cierra. Lo que se guarda es un fijo
// común (ver crearFijo).
export default function EmpezarFijos() {
  const { uid, perfil, categorias, fijos, mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  const navegar = useNavigate()
  const hoyTexto = fechaAInput(useHoy())
  const [borradores, setBorradores] = useState({}) // lo escrito y sin guardar, por opción
  const [abierta, setAbierta] = useState(null) // clave de la opción abierta
  const [error, setError] = useState('')
  const tarjetas = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)
  const vigentes = fijos.filter((f) => !f.hasta)
  const { principales, resto } = seccionesDeFijos(categorias, vigentes)
  // "Ver más" ya viene abierto si hay algo cargado ahí.
  const [verMas, setVerMas] = useState(() => resto.some((g) => g.opciones.some((o) => o.fijo)))

  function cambiar(campos) {
    setBorradores((antes) => ({ ...antes, [abierta]: { ...antes[abierta], ...campos } }))
    setError('')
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

  // Tocar otra opción no pierde lo escrito en la anterior. Tocar la abierta, la cierra.
  function alternar(clave, categoria, opcion = null) {
    setError('')
    if (abierta === clave) return setAbierta(null)
    setBorradores((antes) => ({
      ...antes,
      [clave]: antes[clave] ?? {
        categoriaId: categoria.id,
        tipo: categoria.tipo,
        subcategoriaId: opcion?.subcategoriaId ?? null,
        nombre: opcion?.nombre ?? '',
        aproximado: opcion?.aproximado ?? false,
        frecuencia: opcion?.frecuencia ?? 'mensual',
        monto: '',
        fecha: '',
        tarjetaId: null,
        detalle: !opcion, // muestra frecuencia, tarjeta y si el monto cambia
      },
    }))
    setAbierta(clave)
  }

  function guardar(e) {
    e.preventDefault()
    const f = borradores[abierta]
    const monto = parsearMonto(f.monto)
    if (!f.nombre.trim()) return setError('Poné un nombre.')
    if (!(monto > 0)) return setError('Falta el monto. Si cambia, poné uno aproximado.')
    if (!f.fecha) return setError(f.tipo === 'gasto' ? 'Falta cuándo vence.' : 'Falta cuándo lo cobrás.')
    if (f.fecha < hoyTexto) return setError('Poné la fecha del próximo: hoy o más adelante.')
    const { listo: guardado } = crearFijo(uid, {
      tipo: f.tipo,
      monto,
      moneda: 'ARS',
      concepto: f.nombre.trim(),
      categoriaId: f.categoriaId,
      subcategoriaId: f.subcategoriaId,
      aproximado: f.aproximado,
      frecuencia: f.frecuencia,
      desde: fechaDesdeInput(f.fecha),
      medioPagoId: f.tipo === 'gasto' ? f.tarjetaId : null,
    })
    guardado.catch((err) => mostrarAviso({ mensaje: `No se pudo guardar: ${err.message}`, error: true }))
    setBorradores(({ [abierta]: _guardado, ...resto }) => resto)
    setAbierta(null)
  }

  // Lo que se empezó y no se guardó: se avisa antes de seguir, para no perderlo.
  const sinGuardar = Object.keys(borradores).find((clave) => borradores[clave].monto)

  function faltaGuardar() {
    if (!sinGuardar) return false
    setAbierta(sinGuardar)
    setError('Te falta guardar este. Si no lo querés, tocá “Descartar”.')
    return true
  }

  // "Seguir después": lo guardado queda, y el paso sigue pendiente en el Inicio.
  function despues() {
    if (!faltaGuardar()) navegar('/')
  }

  function listo() {
    if (faltaGuardar()) return
    marcarPasoListo(uid, 'fijos').catch((e) =>
      mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }),
    )
    navegar(perfil.cargoSaldo === false ? '/ajustes/saldo' : '/')
  }

  function descartar() {
    setBorradores(({ [abierta]: _descartado, ...resto }) => resto)
    setAbierta(null)
    setError('')
  }

  const editor = (f) => (
    <form key={abierta} ref={mostrarEntero} className="fijo-nuevo" onSubmit={guardar} noValidate>
      <div className="campo fijo-nuevo-titulo">
        <input
          aria-label="Nombre"
          placeholder="Nombre"
          value={f.nombre}
          maxLength={80}
          onChange={(e) => cambiar({ nombre: e.target.value })}
        />
        <button type="button" className="boton-texto" onClick={descartar}>
          Descartar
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
            onChange={(e) => cambiar({ monto: formatearEntradaMonto(e.target.value, f.monto) })}
          />
        </label>
        <label className="campo">
          <span>{f.tipo === 'gasto' ? 'Próximo vencimiento' : 'Próximo cobro'}</span>
          <input type="date" min={hoyTexto} value={f.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} />
        </label>
      </div>
      {f.detalle ? (
        <>
          <label className="campo">
            <span>¿Cada cuánto?</span>
            <select value={f.frecuencia} onChange={(e) => cambiar({ frecuencia: e.target.value })}>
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
                <Chip activo={!f.tarjetaId} onClick={() => cambiar({ tarjetaId: null })}>
                  No
                </Chip>
                {tarjetas.map((m) => (
                  <Chip key={m.id} activo={f.tarjetaId === m.id} onClick={() => cambiar({ tarjetaId: m.id })}>
                    {m.nombre}
                  </Chip>
                ))}
              </div>
            </Bloque>
          )}
          <Interruptor
            activo={f.aproximado}
            onCambiar={(aproximado) => cambiar({ aproximado })}
            texto="El monto cambia cada vez"
          />
        </>
      ) : (
        <button type="button" className="fijo-nuevo-resumen" onClick={() => cambiar({ detalle: true })}>
          {resumen(f)} · <span className="fijo-nuevo-cambiar">Cambiar</span>
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-primario">
        Guardar
      </button>
    </form>
  )

  const grupo = ({ categoria, opciones, otro }) => {
    const claveDe = (o) => `${categoria.id}/${o.nombre}`
    const nueva = `${categoria.id}/+`
    const esDeAca = (otro && abierta === nueva) || opciones.some((o) => !o.fijo && claveDe(o) === abierta)
    return (
      <Bloque key={categoria.id} titulo={categoria.nombre}>
        <div className="chips">
          {opciones.map((o) =>
            o.fijo ? (
              <Link
                key={o.fijo.id}
                to={`/ajustes/fijos/${o.fijo.id}`}
                state={{ desde: '/empezar/fijos' }}
                className="chip activo cargado"
                style={{ '--chip-color': categoria.color }}
              >
                <span aria-hidden="true">✓</span> {o.nombre}
                <span className="solo-lectores">, cargado. Ver o editar</span>
              </Link>
            ) : (
              <Chip
                key={o.nombre}
                color={categoria.color}
                className={claveDe(o) === abierta ? 'abierta' : ''}
                onClick={() => alternar(claveDe(o), categoria, o)}
              >
                {o.nombre}
              </Chip>
            ),
          )}
          {otro && (
            <Chip
              className={`chip-nueva ${abierta === nueva ? 'abierta' : ''}`}
              onClick={() => alternar(nueva, categoria)}
            >
              + Otro
            </Chip>
          )}
        </div>
        {esDeAca && borradores[abierta] && editor(borradores[abierta])}
      </Bloque>
    )
  }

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
        Te ayudamos a cargar los datos fijos que se repiten periódicamente. Tocá los que tengas y poné el monto y la
        fecha del <strong>próximo</strong>: después aparecen solos. Los demás, dejalos como están.
      </p>

      <div className="form-carga">
        {principales.map(grupo)}
        {resto.length > 0 &&
          (verMas ? (
            <>
              <p className="subtitulo">Lo que no suele ser fijo</p>
              {resto.map(grupo)}
            </>
          ) : (
            <button type="button" className="boton-texto alinear-izquierda" onClick={() => setVerMas(true)}>
              Ver más: lo que no suele ser fijo ▾
            </button>
          ))}

        {/* Con uno abierto no queda fijo abajo: taparía su “Guardar”. */}
        <div className={`pie-paso grilla-2 ${abierta ? '' : 'fijo-abajo'}`}>
          <button type="button" className="boton-secundario" onClick={despues}>
            Seguir después
          </button>
          <button type="button" className="boton-primario" onClick={listo}>
            {vigentes.length > 0 ? `Listo, cargué ${vigentes.length}` : 'No tengo ninguno'}
          </button>
        </div>
      </div>
    </section>
  )
}
