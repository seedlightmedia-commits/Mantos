// CÓDIGOS PROMOCIONALES DE INFLUENCERS
// Para agregar uno, copia una línea: CODIGO (en MAYÚSCULAS, sin espacios): porcentaje.
export const CODIGOS: Record<string, number> = {
  TEY: 10, 
  Tey: 10,
  tey: 10,
  Susi:10,
  SUSI:10,
  susi:10, // cámbialo por el código real
}

export const limpiarCodigo = (texto: unknown) =>
  typeof texto === 'string' ? texto.replace(/\s+/g, '').toUpperCase().slice(0, 30) : ''

// El descuento del código se aplica sobre el total que ya tiene la oferta por cantidad.
export function aplicarCodigo(total: number, texto: unknown) {
  const codigo = limpiarCodigo(texto)
  const porcentaje = Object.hasOwn(CODIGOS, codigo) ? CODIGOS[codigo] : 0
  const descuento = Math.round((total * porcentaje) / 100)
  return { codigo: porcentaje ? codigo : '', porcentaje, descuento, total: total - descuento }
}
