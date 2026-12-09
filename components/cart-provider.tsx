
'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react'

import type { Product } from '@/data/products'
import { formatPrice } from '@/data/products'
import { getActiveOffer, getPromo, tierText } from '@/lib/promo'

type CartLine = {
  key: string
  product: Product
  size: string
  quantity: number
}

type CartContextValue = {
  lines: CartLine[]
  count: number
  subtotal: number
  add: (product: Product, size: string, quantity: number) => void
  remove: (key: string) => void
  update: (key: string, quantity: number) => void
  open: boolean
  setOpen: (open: boolean) => void
}

type Buyer = {
  name: string
  phone: string
  city: string
  address: string
  neighborhood: string
  addressDetails: string
  deliveryNotes: string
  email: string
}

const EMPTY_BUYER: Buyer = {
  name: '',
  phone: '',
  city: '',
  address: '',
  neighborhood: '',
  addressDetails: '',
  deliveryNotes: '',
  email: '',
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('mantos-cart')
      if (saved) setLines(JSON.parse(saved) as CartLine[])
    } catch {
      window.localStorage.removeItem('mantos-cart')
    }

    setReady(true)
  }, [])

  useEffect(() => {
    if (ready) {
      window.localStorage.setItem('mantos-cart', JSON.stringify(lines))
    }
  }, [lines, ready])

  const value = useMemo<CartContextValue>(() => ({
    lines,
    open,
    setOpen,

    count: lines.reduce((total, line) => total + line.quantity, 0),

    subtotal: lines.reduce(
      (total, line) => total + line.product.price * line.quantity,
      0
    ),

    add: (product, size, quantity) => setLines((current) => {
      const key = `${product.id}-${size}`
      const existing = current.find((line) => line.key === key)

      return existing
        ? current.map((line) =>
            line.key === key
              ? { ...line, quantity: line.quantity + quantity }
              : line
          )
        : [...current, { key, product, size, quantity }]
    }),

    remove: (key) =>
      setLines((current) => current.filter((line) => line.key !== key)),

    update: (key, quantity) =>
      setLines((current) =>
        current.map((line) =>
          line.key === key
            ? { ...line, quantity: Math.max(1, quantity) }
            : line
        )
      ),
  }), [lines, open])

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartDrawer />
    </CartContext.Provider>
  )
}

export function useCart() {
  const value = useContext(CartContext)

  if (!value) {
    throw new Error('useCart must be used inside CartProvider')
  }

  return value
}

// Estilo de los letreros de promociones.
function bannerStyle(
  blackFriday: boolean,
  big: boolean
): CSSProperties {
  const base: CSSProperties = {
    padding: big ? '14px' : '10px 12px',
    marginBottom: 8,
    lineHeight: 1.4,
    fontSize: big ? 15 : 13,
  }

  if (blackFriday) {
    return big
      ? {
          ...base,
          background: '#e10600',
          color: 'var(--ivory)',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          fontWeight: 600,
        }
      : {
          ...base,
          background: '#111',
          color: 'var(--ivory)',
          borderLeft: '4px solid #e10600',
        }
  }

  return big
    ? {
        ...base,
        background: 'var(--ink)',
        color: 'var(--ivory)',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        fontWeight: 600,
      }
    : {
        ...base,
        border: '1px solid var(--line)',
        background: 'var(--beige)',
      }
}

// Promociones de la bolsa.
function CartOffers({ count }: { count: number }) {
  const { source, tiers } = getActiveOffer()

  if (tiers.length === 0) return null

  const promo = getPromo(count, 0)
  const blackFriday = source === 'black-friday'
  const accent = blackFriday ? '#e10600' : 'var(--ink)'
  const steps = Math.max(...tiers.map((tier) => tier.from))

  return (
    <div style={{ padding: '0 0 14px' }}>
      {blackFriday && (
        <div
          className="eyebrow"
          style={{ color: '#e10600', marginBottom: 8 }}
        >
          BLACK FRIDAY
        </div>
      )}

      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
        {Array.from({ length: steps }, (_, index) => index + 1).map((step) => {
          const tier = tiers.find((item) => item.from === step)

          return (
            <div key={step} style={{ flex: 1 }}>
              <div
                style={{
                  height: 6,
                  background: count >= step ? accent : '#cfc9c0',
                }}
              />

              <div
                style={{
                  fontSize: 10,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  marginTop: 4,
                  opacity: 0.7,
                  textAlign: 'center',
                  minHeight: 12,
                }}
              >
                {tier
                  ? `${step} · ${tier.percent}%${tier.freeShippingBogota ? ' + envío' : ''}`
                  : ''}
              </div>
            </div>
          )
        })}
      </div>

      {tiers.filter((tier) => tier.message).map((tier) => (
        <div key={tier.from} style={bannerStyle(blackFriday, !!tier.big)}>
          {count >= tier.from ? '✓ ' : ''}
          {tierText(tier)}
        </div>
      ))}

      <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 600 }}>
        {promo.nudge}
      </p>
    </div>
  )
}

const fieldLabelStyle: CSSProperties = {
  display: 'grid',
  gap: 7,
  fontSize: 10,
  letterSpacing: '0.07em',
  fontWeight: 600,
  color: 'var(--ink)',
}

const fieldInputStyle: CSSProperties = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
  padding: '13px 12px',
  border: '1px solid #c9c2b8',
  borderRadius: 2,
  background: '#fff',
  color: '#242424',
  fontFamily: 'inherit',
  fontSize: 14,
  letterSpacing: 'normal',
  outlineColor: 'var(--ink)',
}

function CartDrawer() {
  const {
    lines,
    count,
    open,
    setOpen,
    subtotal,
    remove,
    update,
  } = useCart()

  const promo = getPromo(count, subtotal)

  const [buyer, setBuyer] = useState<Buyer>(EMPTY_BUYER)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')

  function updateBuyer(field: keyof Buyer, value: string) {
    setBuyer((current) => ({
      ...current,
      [field]: value,
    }))
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (submitting || lines.length === 0) return

    setSubmitting(true)
    setCheckoutError('')

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          buyer,
          lines: lines.map((line) => ({
            productId: line.product.id,
            size: line.size,
            quantity: line.quantity,
          })),
        }),
      })

      const result = await response.json()

      if (!response.ok || !result.ok || !result.whatsappUrl) {
        throw new Error(
          result.error || 'No pudimos registrar tu pedido.'
        )
      }

      window.location.assign(result.whatsappUrl)

    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : 'Ocurrió un error. Intenta nuevamente.'
      )

      setSubmitting(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setOpen(false)
        }
      }}
    >
      <aside
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        style={{
          maxHeight: '100dvh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div className="drawer-head">
          <h2 id="cart-title">
            TU BOLSA <span>({count})</span>
          </h2>

          <button
            className="icon-button dark-icon"
            aria-label="Cerrar bolsa"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="cart-empty">
            <p>Tu bolsa está esperando una historia.</p>

            <button
              className="text-link"
              onClick={() => setOpen(false)}
            >
              CONTINUAR COMPRANDO <span>→</span>
            </button>
          </div>
        ) : (
          <>
            <CartOffers count={count} />

            <div className="cart-lines">
              {lines.map((line) => (
                <article className="cart-line" key={line.key}>
                  <img
                    src={line.product.images.front}
                    alt={line.product.name}
                  />

                  <div className="cart-line-info">
                    <h3>{line.product.name}</h3>
                    <p>Talla {line.size}</p>

                    <div className="cart-quantity">
                      <button
                        aria-label="Disminuir cantidad"
                        onClick={() =>
                          update(line.key, line.quantity - 1)
                        }
                      >
                        −
                      </button>

                      <span>{line.quantity}</span>

                      <button
                        aria-label="Aumentar cantidad"
                        onClick={() =>
                          update(line.key, line.quantity + 1)
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="cart-line-price">
                    <span>
                      {formatPrice(line.product.price * line.quantity)}
                    </span>

                    <button
                      className="remove-link"
                      onClick={() => remove(line.key)}
                    >
                      Eliminar
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="cart-bottom">
              <div className="subtotal-row">
                <span>Subtotal</span>
                <strong>{formatPrice(subtotal)}</strong>
              </div>

              {promo.discount > 0 && (
                <div
                  className="subtotal-row"
                  style={{ marginTop: 8 }}
                >
                  <span>
                    {promo.label} (−{promo.percent}%)
                  </span>

                  <strong style={{ color: '#e10600' }}>
                    −{formatPrice(promo.discount)}
                  </strong>
                </div>
              )}

              {promo.freeShippingBogota && (
                <div
                  className="subtotal-row"
                  style={{ marginTop: 8 }}
                >
                  <span>Envío</span>
                  <strong>GRATIS en Bogotá</strong>
                </div>
              )}

              <div
                className="subtotal-row"
                style={{
                  marginTop: 8,
                  paddingTop: 8,
                  borderTop: '1px solid var(--line)',
                }}
              >
                <span>Total</span>
                <strong>{formatPrice(promo.total)}</strong>
              </div>

              <p>{promo.shippingNote}</p>

              <form
                onSubmit={submitOrder}
                style={{
                  display: 'grid',
                  gap: 14,
                  marginTop: 22,
                }}
              >
                <div style={{ marginBottom: 2 }}>
                  <p
                    style={{
                      margin: '0 0 5px',
                      fontSize: 12,
                      fontWeight: 600,
                      letterSpacing: '0.1em',
                    }}
                  >
                    DATOS PARA TU ENTREGA
                  </p>

                  <p
                    style={{
                      margin: 0,
                      fontSize: 12,
                      lineHeight: 1.6,
                      color: 'var(--muted)',
                    }}
                  >
                    Déjanos tus datos para registrar tu pedido y coordinar
                    la entrega de tus prendas.
                  </p>
                </div>

                <label style={fieldLabelStyle}>
                  NOMBRE COMPLETO *
                  <input
                    style={fieldInputStyle}
                    required
                    autoComplete="name"
                    placeholder="Tu nombre y apellidos"
                    value={buyer.name}
                    onChange={(event) =>
                      updateBuyer('name', event.target.value)
                    }
                    maxLength={120}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  CELULAR / WHATSAPP *
                  <input
                    style={fieldInputStyle}
                    required
                    type="tel"
                    autoComplete="tel"
                    placeholder="300 000 0000"
                    value={buyer.phone}
                    onChange={(event) =>
                      updateBuyer('phone', event.target.value)
                    }
                    maxLength={30}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  CORREO ELECTRÓNICO
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 400,
                      letterSpacing: 0,
                      color: 'var(--muted)',
                    }}
                  >
                    Opcional
                  </span>
                  <input
                    style={fieldInputStyle}
                    type="email"
                    autoComplete="email"
                    placeholder="tunombre@correo.com"
                    value={buyer.email}
                    onChange={(event) =>
                      updateBuyer('email', event.target.value)
                    }
                    maxLength={160}
                  />
                </label>

                <div
                  style={{
                    borderTop: '1px solid var(--line)',
                    paddingTop: 17,
                    marginTop: 3,
                  }}
                >
                  <p
                    style={{
                      margin: '0 0 5px',
                      fontSize: 12,
                      fontWeight: 600,
                      letterSpacing: '0.1em',
                    }}
                  >
                    DIRECCIÓN DE ENTREGA
                  </p>

                  <p
                    style={{
                      margin: 0,
                      fontSize: 12,
                      lineHeight: 1.6,
                      color: 'var(--muted)',
                    }}
                  >
                    Indícanos dónde quieres recibir tu pedido.
                  </p>
                </div>

                <label style={fieldLabelStyle}>
                  CIUDAD *
                  <input
                    style={fieldInputStyle}
                    required
                    autoComplete="address-level2"
                    placeholder="Ej. Bogotá"
                    value={buyer.city}
                    onChange={(event) =>
                      updateBuyer('city', event.target.value)
                    }
                    maxLength={120}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  DIRECCIÓN COMPLETA *
                  <input
                    style={fieldInputStyle}
                    required
                    autoComplete="street-address"
                    placeholder="Ej. Calle 123 # 45-67"
                    value={buyer.address}
                    onChange={(event) =>
                      updateBuyer('address', event.target.value)
                    }
                    maxLength={200}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  BARRIO *
                  <input
                    style={fieldInputStyle}
                    required
                    placeholder="Nombre del barrio"
                    value={buyer.neighborhood}
                    onChange={(event) =>
                      updateBuyer('neighborhood', event.target.value)
                    }
                    maxLength={120}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  TORRE, APARTAMENTO O CASA
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 400,
                      letterSpacing: 0,
                      color: 'var(--muted)',
                    }}
                  >
                    Opcional
                  </span>
                  <input
                    style={fieldInputStyle}
                    placeholder="Ej. Torre 2, apartamento 304"
                    value={buyer.addressDetails}
                    onChange={(event) =>
                      updateBuyer('addressDetails', event.target.value)
                    }
                    maxLength={160}
                  />
                </label>

                <label style={fieldLabelStyle}>
                  INDICACIONES ADICIONALES
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 400,
                      letterSpacing: 0,
                      color: 'var(--muted)',
                    }}
                  >
                    Opcional
                  </span>
                  <textarea
                    style={{
                      ...fieldInputStyle,
                      minHeight: 76,
                      resize: 'vertical',
                    }}
                    placeholder="Portería, referencias para llegar u otras indicaciones."
                    value={buyer.deliveryNotes}
                    onChange={(event) =>
                      updateBuyer('deliveryNotes', event.target.value)
                    }
                    maxLength={300}
                  />
                </label>

                <p
                  style={{
                    margin: 0,
                    fontSize: 11,
                    lineHeight: 1.6,
                    color: 'var(--muted)',
                  }}
                >
                  Tus datos se utilizarán para gestionar tu pedido y
                  coordinar su entrega.
                </p>

                {checkoutError && (
                  <p
                    role="alert"
                    style={{
                      color: '#b42318',
                      margin: 0,
                      fontSize: 12,
                      lineHeight: 1.5,
                    }}
                  >
                    {checkoutError}
                  </p>
                )}

                <button
                  className="button button-dark full-width"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? 'REGISTRANDO PEDIDO…' : 'FINALIZAR COMPRA'}
                  <span>→</span>
                </button>
              </form>

              <button
                className="text-link continue-link"
                onClick={() => setOpen(false)}
              >
                CONTINUAR COMPRANDO
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
