'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react'

import type { Product } from "@/data/products"
import { formatPrice } from "@/data/products"
import { getActiveOffer, getPromo, tierText } from '@/lib/promo'
import { aplicarCodigo } from "@/lib/codigos"

declare global {
  interface Window {
    fbq?: (
      command: string,
      eventName: string,
      params?: Record<string, unknown>
    ) => void
  }
}

type CartLine = { key: string; product: Product; size: string; quantity: number }
type CartContextValue = { lines: CartLine[]; count: number; subtotal: number; add: (product: Product, size: string, quantity: number) => void; remove: (key: string) => void; update: (key: string, quantity: number) => void; open: boolean; setOpen: (open: boolean) => void }
const CartContext = createContext<CartContextValue | null>(null)


export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    try { const saved = window.localStorage.getItem('mantos-cart'); if (saved) setLines(JSON.parse(saved) as CartLine[]) } catch { window.localStorage.removeItem('mantos-cart') }
    setReady(true)
  }, [])
  useEffect(() => { if (ready) window.localStorage.setItem('mantos-cart', JSON.stringify(lines)) }, [lines, ready])
const value = useMemo<CartContextValue>(() => ({
  lines,
  open,
  setOpen,
  count: lines.reduce((total, line) => total + line.quantity, 0),
  subtotal: lines.reduce((total, line) => total + line.product.price * line.quantity, 0),

  add: (product: Product, size: string, quantity: number) => {
    if (typeof window !== "undefined" && window.fbq) {
      window.fbq("track", "AddToCart", {
        content_ids: [String(product.id)],
        content_name: product.name,
        content_type: "product",
        contents: [
          {
            id: String(product.id),
            quantity,
            item_price: product.price,
          },
        ],
        value: product.price * quantity,
        currency: "COP",
      })
    }

    setLines((current) => {
      const key = "${product.id}-${size}"
      const existing = current.find((line) => line.key === key)

      return existing
        ? current.map((line) =>
            line.key === key
              ? { ...line, quantity: line.quantity + quantity }
              : line
          )
        : [...current, { key, product, size, quantity }]
    })
  },

  remove: (key: string) =>
    setLines((current) => current.filter((line) => line.key !== key)),

  update: (key: string, quantity: number) =>
    setLines((current) =>
      current.map((line) =>
        line.key === key
          ? { ...line, quantity: Math.max(1, quantity) }
          : line
      )
    ),
}), [lines, open])
  return <CartContext.Provider value={value}>{children}<CartDrawer /></CartContext.Provider>
}

export function useCart() {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}

// Estilo de cada letrero de la bolsa. Los normales usan la paleta de la página;
// los de Black Friday van en negro y rojo. La tipografía se hereda de la página.
function bannerStyle(blackFriday: boolean, big: boolean): CSSProperties {
  const base: CSSProperties = { padding: big ? '14px' : '10px 12px', marginBottom: 8, lineHeight: 1.4, fontSize: big ? 15 : 13 }
  if (blackFriday) {
    return big
      ? { ...base, background: '#e10600', color: 'var(--ivory)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }
      : { ...base, background: '#111', color: 'var(--ivory)', borderLeft: '4px solid #e10600' }
  }
  return big
    ? { ...base, background: 'var(--ink)', color: 'var(--ivory)', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }
    : { ...base, border: '1px solid var(--line)', background: 'var(--beige)' }
}

// Letreros de ofertas en la bolsa: barra de progreso + un aviso por nivel.
// Los textos y porcentajes se editan en lib/promo.ts
function CartOffers({ count }: { count: number }) {
  const { source, tiers } = getActiveOffer()
  if (tiers.length === 0) return null
  const promo = getPromo(count, 0)
  const blackFriday = source === 'black-friday'
  const accent = blackFriday ? '#e10600' : 'var(--ink)'
  const steps = Math.max(...tiers.map((tier) => tier.from))
  return <div style={{ padding: '0 0 14px' }}>
    {blackFriday && <div className="eyebrow" style={{ color: '#e10600', marginBottom: 8 }}>BLACK FRIDAY</div>}
    <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
      {Array.from({ length: steps }, (_, index) => index + 1).map((step) => {
        const tier = tiers.find((item) => item.from === step)
        return <div key={step} style={{ flex: 1 }}>
          <div style={{ height: 6, background: count >= step ? accent : '#cfc9c0' }} />
          <div style={{ fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 4, opacity: 0.7, textAlign: 'center', minHeight: 12 }}>{tier ? `${step} · ${tier.percent}%${tier.freeShippingBogota ? ' + envío' : ''}` : ''}</div>
        </div>
      })}
    </div>
    {tiers.filter((tier) => tier.message).map((tier) => <div key={tier.from} style={bannerStyle(blackFriday, !!tier.big)}>
      {count >= tier.from ? '✓ ' : ''}{tierText(tier)}
    </div>)}
    <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 600 }}>{promo.nudge}</p>
  </div>
}

function CartDrawer() {
  const { lines, count, open, setOpen, subtotal, remove, update } = useCart()
  const promo = getPromo(count, subtotal)
  const [buyer, setBuyer] = useState({
    name: '',
    phone: '',
    email: '',
    city: '',
    address: '',
    neighborhood: '',
    addressDetails: '',
    deliveryNotes: '',
  })
  const [promoCode, setPromoCode] = useState('')
  const codigo = aplicarCodigo(promo.total, promoCode)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [open])

  function updateBuyer(field: keyof typeof buyer, value: string) {
    setBuyer((current) => ({ ...current, [field]: value }))
  }

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || lines.length === 0) return
    setSubmitting(true)
    if (typeof window !== "undefined" && window.fbq) {
  window.fbq("track", "InitiateCheckout", {
    value: subtotal,
    currency: "COP",
    content_type: "product",
    num_items: count,
  })
}
    setCheckoutError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer, promoCode, lines: lines.map((line) => ({ productId: line.product.id, size: line.size, quantity: line.quantity })) }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok || !result.whatsappUrl) throw new Error(result.error || 'No pudimos registrar tu pedido.')
      window.location.assign(result.whatsappUrl)
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Ocurrió un error. Intenta nuevamente.')
      setSubmitting(false)
    }
  }
  if (!open) return null
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
    <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
      <div className="drawer-head"><h2 id="cart-title">TU BOLSA <span>({lines.reduce((sum, line) => sum + line.quantity, 0)})</span></h2><button className="icon-button dark-icon" aria-label="Cerrar bolsa" onClick={() => setOpen(false)}>×</button></div>
      {lines.length === 0 ? <div className="cart-empty"><p>Tu bolsa está esperando una historia.</p><button className="text-link" onClick={() => setOpen(false)}>CONTINUAR COMPRANDO <span>→</span></button></div> : <>
        <div className="cart-scroll-area">
          <CartOffers count={count} />
          <div className="cart-lines">{lines.map((line) => <article className="cart-line" key={line.key}>
            <img src={line.product.images.front} alt={line.product.name} />
            <div className="cart-line-info"><h3>{line.product.name}</h3><p>Talla {line.size}</p><div className="cart-quantity"><button aria-label="Disminuir cantidad" onClick={() => update(line.key, line.quantity - 1)}>−</button><span>{line.quantity}</span><button aria-label="Aumentar cantidad" onClick={() => update(line.key, line.quantity + 1)}>+</button></div></div>
            <div className="cart-line-price"><span>{formatPrice(line.product.price * line.quantity)}</span><button className="remove-link" onClick={() => remove(line.key)}>Eliminar</button></div>
          </article>)}</div>
          <div className="cart-bottom"><div className="subtotal-row"><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>{promo.discount > 0 && <div className="subtotal-row" style={{ marginTop: 8 }}><span>{promo.label} (−{promo.percent}%)</span><strong style={{ color: '#e10600' }}>−{formatPrice(promo.discount)}</strong></div>}{promo.freeShippingBogota && <div className="subtotal-row" style={{ marginTop: 8 }}><span>Envío</span><strong>GRATIS en Bogotá</strong></div>}{codigo.descuento > 0 && <div className="subtotal-row" style={{ marginTop: 8 }}><span>Código {codigo.codigo} (−{codigo.porcentaje}%)</span><strong style={{ color: '#e10600' }}>−{formatPrice(codigo.descuento)}</strong></div>}{(promo.discount > 0 || codigo.descuento > 0) && <div className="subtotal-row" style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}><span>Total</span><strong>{formatPrice(codigo.total)}</strong></div>}
            <div className="checkout-fields" style={{ margin: '14px 0' }}><label className="checkout-field">Código promocional<input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} maxLength={30} placeholder="Escribe tu código" autoComplete="off" /></label>{promoCode.trim() && <p role="status" style={{ margin: 0, fontSize: 12 }}>{codigo.codigo ? '✓ Código aplicado' : 'Código no válido'}</p>}</div><p>{promo.shippingNote}</p>
            <form className="checkout-form" onSubmit={submitOrder}>
              <div className="checkout-intro"><h3>DATOS PARA TU ENTREGA</h3><p>Completa tus datos para registrar tu pedido y coordinar el envío de tus prendas.</p></div>
              <section className="checkout-section" aria-labelledby="personal-info-title">
                <h4 id="personal-info-title">Información personal</h4>
                <div className="checkout-fields">
                  <label className="checkout-field">Nombre completo *<input required autoComplete="name" value={buyer.name} onChange={(e) => updateBuyer('name', e.target.value)} maxLength={120} placeholder="Tu nombre y apellidos" /></label>
                  <label className="checkout-field">Celular / WhatsApp *<input required type="tel" autoComplete="tel" value={buyer.phone} onChange={(e) => updateBuyer('phone', e.target.value)} maxLength={30} placeholder="300 000 0000" /></label>
                  <label className="checkout-field">Correo electrónico (Opcional)<input type="email" autoComplete="email" value={buyer.email} onChange={(e) => updateBuyer('email', e.target.value)} maxLength={160} placeholder="tunombre@correo.com" /></label>
                </div>
              </section>
              <section className="checkout-section" aria-labelledby="delivery-address-title">
                <h4 id="delivery-address-title">Dirección de entrega</h4>
                <div className="checkout-fields">
                  <label className="checkout-field">Ciudad *<input required autoComplete="address-level2" value={buyer.city} onChange={(e) => updateBuyer('city', e.target.value)} maxLength={120} placeholder="Bogotá" /></label>
                  <label className="checkout-field">Dirección completa *<input required autoComplete="street-address" value={buyer.address} onChange={(e) => updateBuyer('address', e.target.value)} maxLength={200} placeholder="Ej. Calle 123 # 45-67" /></label>
                  <label className="checkout-field">Barrio *<input required autoComplete="address-level3" value={buyer.neighborhood} onChange={(e) => updateBuyer('neighborhood', e.target.value)} maxLength={120} placeholder="Nombre del barrio" /></label>
                  <label className="checkout-field">Casa, apartamento, torre o conjunto *<input required value={buyer.addressDetails} onChange={(e) => updateBuyer('addressDetails', e.target.value)} maxLength={160} placeholder="Torre 2, apartamento 304, casa..." /></label>
                  <label className="checkout-field">Indicaciones adicionales *<textarea required value={buyer.deliveryNotes} onChange={(e) => updateBuyer('deliveryNotes', e.target.value)} maxLength={300} rows={3} placeholder="Portería, referencias para llegar..." /></label>
                </div>
              </section>
              {checkoutError && <p role="alert" className="checkout-error">{checkoutError}</p>}
              <p className="checkout-privacy">Usaremos estos datos para registrar tu pedido, coordinar la entrega y contactarte por WhatsApp.</p>
              <button className="button button-dark full-width" type="submit" disabled={submitting}>{submitting ? 'REGISTRANDO PEDIDO…' : 'FINALIZAR COMPRA'} <span>→</span></button>
            </form>
            <button className="text-link continue-link" onClick={() => setOpen(false)}>CONTINUAR COMPRANDO</button>
          </div>
        </div>
      </>}
    </aside>
  </div>
}
