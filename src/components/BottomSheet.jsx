import { useEffect } from 'react'

// Panel que sube desde abajo ("bottom sheet"). Lo vamos a usar para la carga
// rápida. Se cierra tocando afuera o con la tecla Escape.
export default function BottomSheet({ abierto, onCerrar, titulo, children }) {
  useEffect(() => {
    if (!abierto) return
    const alPresionar = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', alPresionar)
    // Limpieza: al cerrarse, sacamos el listener para no acumularlos.
    return () => window.removeEventListener('keydown', alPresionar)
  }, [abierto, onCerrar])

  if (!abierto) return null

  return (
    <div className="sheet-fondo" onClick={onCerrar}>
      {/* stopPropagation: un toque dentro del panel no debe cerrarlo */}
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-manija" aria-hidden="true" />
        <h2 className="sheet-titulo">{titulo}</h2>
        {children}
      </div>
    </div>
  )
}
