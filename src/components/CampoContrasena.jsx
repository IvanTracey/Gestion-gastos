import { useId, useState } from 'react'

// Campo de contraseña con botón para mostrarla: en el celular es fácil
// equivocarse tipeando, y ver lo que escribiste evita frustraciones.
// autoComplete le dice al navegador y al gestor de contraseñas qué hacer:
//   "current-password" → ofrece la contraseña guardada (login)
//   "new-password"     → ofrece generar una nueva (registro)
export default function CampoContrasena({ etiqueta = 'Contraseña', valor, onCambiar, autoComplete, ayuda }) {
  const [visible, setVisible] = useState(false)
  const id = useId() // id único para conectar el <label> con el <input>

  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="campo-con-boton">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={valor}
          onChange={(e) => onCambiar(e.target.value)}
          autoComplete={autoComplete}
          required
        />
        <button
          type="button"
          className="boton-texto"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {ayuda && <span className="campo-ayuda">{ayuda}</span>}
    </div>
  )
}
