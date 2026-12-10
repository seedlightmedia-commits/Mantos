
import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { products, formatPrice } from '@/data/products'
import { getPromo } from '@/lib/promo'
import { aplicarCodigo, limpiarCodigo } from '@/lib/codigos'

export const runtime = 'nodejs'

const APPS_SCRIPT_URL = process.env.MANTOS_APPS_SCRIPT_URL
const APPS_SCRIPT_SECRET = process.env.MANTOS_APPS_SCRIPT_SECRET
const WHATSAPP_NUMBER = '573114769412'

type IncomingLine = {
  productId: string
  size: string
  quantity: number
}

type Buyer = {
  name: string
  phone: string
  city: string
  address: string
  neighborhood: string
  addressDetails: string
  deliveryNotes: string
  email?: string
}

function clean(value: unknown, max = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export async function POST(request: NextRequest) {
  try {
    if (!APPS_SCRIPT_URL || !APPS_SCRIPT_SECRET) {
      return NextResponse.json(
        { error: 'El registro de pedidos no está configurado.' },
        { status: 503 }
      )
    }

    const body = await request.json() as {
      buyer?: Buyer
      lines?: IncomingLine[]
      promoCode?: string
    }

    const buyer = {
      name: clean(body.buyer?.name),
      phone: clean(body.buyer?.phone, 30),
      city: clean(body.buyer?.city),
      address: clean(body.buyer?.address, 200),
      neighborhood: clean(body.buyer?.neighborhood, 120),
      addressDetails: clean(body.buyer?.addressDetails, 160),
      deliveryNotes: clean(body.buyer?.deliveryNotes, 300),
      email: clean(body.buyer?.email, 160),
    }

    if (
      !buyer.name ||
      !buyer.phone ||
      !buyer.city ||
      !buyer.address ||
      !buyer.neighborhood ||
      !buyer.addressDetails ||
      !buyer.deliveryNotes
    ) {
      return NextResponse.json(
        { error: 'Completa todos los campos obligatorios de entrega.' },
        { status: 400 }
      )
    }

    if (buyer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email)) {
      return NextResponse.json(
        { error: 'El correo electrónico no tiene un formato válido.' },
        { status: 400 }
      )
    }

    if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 30) {
      return NextResponse.json(
        { error: 'El carrito no es válido.' },
        { status: 400 }
      )
    }

    const lines = body.lines.map((line) => {
      const product = products.find((item) => item.id === line.productId)
      const size = clean(line.size, 8).toUpperCase()
      const quantity = Number(line.quantity)

      if (
        !product ||
        !product.sizes.map((item) => item.toUpperCase()).includes(size) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 10
      ) {
        throw new Error('Una de las prendas, tallas o cantidades no es válida.')
      }

      return {
        productId: product.id,
        name: product.name,
        size,
        quantity,
        unitPrice: product.price,
        lineTotal: product.price * quantity,
        color: product.color ?? '',
        collection: product.collection,
      }
    })

    const units = lines.reduce((sum, line) => sum + line.quantity, 0)
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0)

    // El descuento se calcula en el servidor, no se recibe del navegador.
    const promo = getPromo(units, subtotal)

    const codigo = aplicarCodigo(promo.total, body.promoCode)
    if (limpiarCodigo(body.promoCode) && !codigo.codigo) {
      return NextResponse.json({ error: 'El código promocional no es válido.' }, { status: 400 })
    }
    const discount = promo.discount + codigo.descuento
    const total = codigo.total

    const orderId = `MAN-${new Date()
      .toISOString()
      .slice(0, 10)
      .replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`

    const eventId = `purchase_${orderId}`
    const createdAt = new Date().toISOString()

    const payload = {
      token: APPS_SCRIPT_SECRET,
      order: {
        orderId,
        createdAt,
        buyer,
        lines,
        units,
        subtotal,
        discount,
        total,
        promoCode: codigo.codigo,
        status: 'PENDIENTE',
        eventId,
      },
    }

    let response: Response

    try {
      response = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify(payload),
        cache: 'no-store',
        redirect: 'follow',
      })
    } catch (networkError) {
      console.error('MANTOS: no se pudo conectar con Apps Script:', networkError)

      return NextResponse.json(
        { error: 'No pudimos registrar tu pedido. Intenta nuevamente.' },
        { status: 502 }
      )
    }

    // Se lee como texto para poder registrar la causa real si Apps Script
    // no devuelve JSON (por ejemplo, una página de inicio de sesión de Google).
    const rawBody = await response.text()
    let result: { ok?: boolean; error?: string } | null = null

    try {
      result = JSON.parse(rawBody)
    } catch {
      result = null
    }

    if (!response.ok || !result?.ok) {
      // Este registro aparece en Vercel → Logs. Nunca incluye el secreto.
      console.error('MANTOS Apps Script error:', {
        orderId,
        httpStatus: response.status,
        contentType: response.headers.get('content-type'),
        scriptError: result?.error ?? null,
        bodyStart: result ? undefined : rawBody.slice(0, 200),
      })

      return NextResponse.json(
        { error: 'No pudimos registrar tu pedido. Intenta nuevamente.' },
        { status: 502 }
      )
    }

    const itemText = lines.map((line, index) =>
      `${index + 1}. ${line.name} (${line.color || 'Color según producto'})
Talla: ${line.size}
Cantidad: ${line.quantity}
Precio: ${formatPrice(line.unitPrice)}
Subtotal: ${formatPrice(line.lineTotal)}`
    ).join('\n\n')

    const message = [
      'Hola MANTOS 👋 Quiero continuar con mi pedido.',
      `Código de pedido: ${orderId}`,
      '',
      itemText,
      '',
      `Prendas: ${units}`,
      `Subtotal: ${formatPrice(subtotal)}`,
      `Descuento: ${formatPrice(discount)}`,
      ...(codigo.codigo ? [`Código promocional: ${codigo.codigo}`] : []),
      `Total a pagar: ${formatPrice(total)}`,
      '',
      'DATOS DEL CLIENTE',
      `Nombre: ${buyer.name}`,
      `Celular: ${buyer.phone}`,
      `Correo: ${buyer.email || 'No proporcionado'}`,
      '',
      'DIRECCIÓN DE ENTREGA',
      `Ciudad: ${buyer.city}`,
      `Dirección: ${buyer.address}`,
      `Barrio: ${buyer.neighborhood}`,
      `Torre / apartamento / casa: ${buyer.addressDetails || 'No especificado'}`,
      `Indicaciones: ${buyer.deliveryNotes || 'Ninguna'}`,
      '',
      'Mi pedido quedó registrado como PENDIENTE. ¿Me confirman disponibilidad y forma de pago?',
    ].join('\n')

    return NextResponse.json({
      ok: true,
      orderId,
      status: 'PENDIENTE',
      whatsappUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`,
      totals: {
        units,
        subtotal,
        discount,
        total,
      },
    })

  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'No pudimos procesar el pedido.'

    return NextResponse.json({ error: message }, { status: 400 })
  }
}
