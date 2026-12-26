import { createContext, useContext, useEffect, useState } from 'react'
import { PRODUCTS } from './products'
const Ctx = createContext()
export const useCart = () => useContext(Ctx)
const load = () => { try { const v = JSON.parse(localStorage.getItem('cart')); return Array.isArray(v) ? v : [] } catch { return [] } }
export function CartProvider({ children }) {
  const [rows, setRows] = useState(load)
  useEffect(() => { try { localStorage.setItem('cart', JSON.stringify(rows)) } catch {} }, [rows])
  // Prices always come from the product list; removed or sold-out products drop out.
  const items = rows.flatMap((r) => { const product = PRODUCTS.find((p) => p.id === r.id && p.inStock); return product ? [{ ...r, product }] : [] })
  const same = (a, b) => a.id === b.id && a.variant === b.variant
  const add = (id, variant, qty) => setRows((rs) => rs.some((r) => same(r, { id, variant }))
    ? rs.map((r) => same(r, { id, variant }) ? { ...r, qty: Math.min(99, r.qty + qty) } : r)
    : [...rs, { id, variant, qty }])
  const setQty = (item, qty) => setRows((rs) => rs.map((r) => same(r, item) ? { ...r, qty: Math.max(1, Math.min(99, qty || 1)) } : r))
  const remove = (item) => setRows((rs) => rs.filter((r) => !same(r, item)))
  const clear = () => setRows([])
  const total = items.reduce((s, i) => s + i.qty * i.product.price, 0)
  const count = items.reduce((s, i) => s + i.qty, 0)
  return <Ctx.Provider value={{ items, add, setQty, remove, clear, total, count }}>{children}</Ctx.Provider>
}
