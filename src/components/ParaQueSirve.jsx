import { PARA_QUE_SIRVE } from '../services/guia.js'
import { IconAgenda, IconCategorias, IconInicio, IconResumen } from './Icons.jsx'

const ICONOS = { categorias: IconCategorias, agenda: IconAgenda, tarjetas: IconResumen, libre: IconInicio }

// Lo que se puede hacer con la app: en la bienvenida y en "Cómo usar la app".
export default function ParaQueSirve() {
  return (
    <ul className="para-que-sirve">
      {PARA_QUE_SIRVE.map((x) => {
        const Icono = ICONOS[x.icono]
        return (
          <li key={x.titulo}>
            <span className="para-que-sirve-icono">
              <Icono />
            </span>
            <span>
              <strong>{x.titulo}</strong>
              <span className="texto-suave chico">{x.texto}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
