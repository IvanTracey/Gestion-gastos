// Capa de datos: la ÚNICA parte de la app que habla con Firestore.
// Las pantallas llaman a estas funciones y no saben dónde se guardan los datos.
// Si mañana pasamos a un backend propio (Node o Python), cambiamos esta
// carpeta y el resto de la app queda igual.
//
// Estructura en Firestore (todo dentro de la carpeta de cada usuario):
//   users/{uid}                 → nombre visible y últimos valores usados
//   users/{uid}/movimientos     → gastos, ingresos, pagos de resumen y ajustes
//   users/{uid}/categorias      → categorías de gastos e ingresos
//   users/{uid}/mediosPago      → efectivo, dinero en cuenta o crédito
//   users/{uid}/periodos        → fechas de cierre y vencimiento de las tarjetas
//   users/{uid}/fijos           → gastos e ingresos fijos (alquiler, luz, sueldo…)
//
// Escrituras "optimistas": las funciones que crean cosas devuelven el id al
// instante y una promesa `listo` que se cumple cuando el servidor confirma.
// Firestore guarda primero en el celular y avisa a las pantallas enseguida,
// así la app no se queda esperando si la señal es mala. Si el servidor
// rechaza la escritura, `listo` falla y la pantalla puede avisar.
//
// El código está repartido por tema en la carpeta datos/ (antes era un solo
// archivo de 700 líneas). Este archivo solo los junta: las pantallas siguen
// importando de 'gastosService.js' y no tienen que saber cómo está repartido.

export { TIPOS_MOVIMIENTO, MONEDAS, ESTADOS, TIPOS_MEDIO_PAGO } from './datos/base.js'
export * from './datos/cuenta.js'
export * from './datos/movimientos.js'
export * from './datos/categorias.js'
export * from './datos/mediosPago.js'
export * from './datos/periodos.js'
export * from './datos/fijos.js'
