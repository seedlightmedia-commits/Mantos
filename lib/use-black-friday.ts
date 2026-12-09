
'use client'

import { useEffect, useState } from 'react'
import { isBlackFridayLive } from '@/lib/promo'

// Empieza apagado para evitar diferencias entre servidor y navegador.
// Revisa el estado de Black Friday cada minuto.
export function useBlackFriday() {
  const [live, setLive] = useState(false)

  useEffect(() => {
    const check = () => setLive(isBlackFridayLive())

    check()

    const timer = setInterval(check, 60_000)

    return () => clearInterval(timer)
  }, [])

  return live
}
