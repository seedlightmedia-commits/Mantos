
// ===========================================================================
// OFERTAS DE LA BOLSA MANTOS
// Este archivo contiene únicamente reglas y cálculos compartidos.
// Puede importarse tanto desde el servidor como desde el navegador.
// ===========================================================================

export type Tier = {
  from: number
  percent: number
  freeShippingBogota: boolean
  message: string
  big?: boolean
}

export const REGULAR_OFFER = {
  enabled: true,
  tiers: [
    { from: 2, percent: 5, freeShippingBogota: false, message: 'Por la compra de tu segunda prenda tienes {percent}% de descuento.' },
    { from: 3, percent: 10, freeShippingBogota: true, big: true, message: 'Si llevas una tercera prenda tienes {percent}% de descuento en todo + envío gratis en Bogotá.' },
  ] as Tier[],
}

export const BLACK_FRIDAY = {
  mode: 'auto' as 'auto' | 'on' | 'off',
  startsAt: '2026-11-27T00:00:00-05:00',
  endsAt: '2026-11-27T23:59:59-05:00',
  tiers: [
    { from: 1, percent: 10, freeShippingBogota: false, message: '' },
    { from: 2, percent: 10, freeShippingBogota: true, message: 'Por la compra del 2.º producto tendrás tu descuento del {percent}% en cada prenda + envío gratis en Bogotá.' },
    { from: 3, percent: 15, freeShippingBogota: true, big: true, message: 'Si llevas una tercera prenda tendrás {percent}% de descuento en todo y sin costo de envío en Bogotá.' },
  ] as Tier[],
}

export function isBlackFridayLive(now: Date = new Date()) {
  if (BLACK_FRIDAY.mode === 'off') return false
  if (BLACK_FRIDAY.mode === 'on') return true

  const time = now.getTime()
  return (
    time >= new Date(BLACK_FRIDAY.startsAt).getTime() &&
    time <= new Date(BLACK_FRIDAY.endsAt).getTime()
  )
}

const sortTiers = (tiers: Tier[]) =>
  [...tiers].sort((a, b) => a.from - b.from)

export function getActiveOffer(): {
  source: 'black-friday' | 'regular' | null
  tiers: Tier[]
} {
  if (isBlackFridayLive()) {
    return { source: 'black-friday', tiers: sortTiers(BLACK_FRIDAY.tiers) }
  }

  if (REGULAR_OFFER.enabled) {
    return { source: 'regular', tiers: sortTiers(REGULAR_OFFER.tiers) }
  }

  return { source: null, tiers: [] }
}

export const tierText = (tier: Tier) =>
  tier.message.replace(/\{percent\}/g, String(tier.percent))

export const tierSummary = (tier: Tier) =>
  `${tier.percent}% de descuento${tier.freeShippingBogota ? ' + envío gratis en Bogotá' : ''}`

const DEFAULT_SHIPPING_NOTE = 'Envío calculado al finalizar la compra.'

export function getPromo(units: number, subtotal: number) {
  const { source, tiers } = getActiveOffer()

  const current = [...tiers].reverse().find((tier) => units >= tier.from)
  const next = tiers.find((tier) => tier.from > units)

  const percent = current?.percent ?? 0
  const discount = Math.round((subtotal * percent) / 100)
  const total = subtotal - discount
  const freeShippingBogota = current?.freeShippingBogota ?? false

  let nudge = ''

  if (tiers.length > 0) {
    if (!next) {
      nudge = '¡Desbloqueaste el máximo beneficio!'
    } else {
      const missing = next.from - units
      const parts: string[] = []

      if (next.percent > percent) {
        parts.push(`${next.percent}% de descuento`)
      }

      if (next.freeShippingBogota && !freeShippingBogota) {
        parts.push('envío gratis en Bogotá')
      }

      nudge = `Añade ${missing} prenda${missing > 1 ? 's' : ''} más y desbloquea ${parts.join(' + ') || 'más beneficios'}.`
    }
  }

  const shippingNote = freeShippingBogota
    ? 'Envío gratis para pedidos en Bogotá. Otras ciudades: se calcula al finalizar.'
    : DEFAULT_SHIPPING_NOTE

  const label = source === 'black-friday' ? 'Black Friday' : 'Descuento'

  return {
    source,
    tiers,
    percent,
    discount,
    total,
    freeShippingBogota,
    shippingNote,
    nudge,
    label,
  }
}
