import { useState, useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PRODUCTS, CATEGORIES } from './products'
import { STORE, money } from './config'
import { useCart } from './cart'

const Price = ({ p }) => <p><b>{money(p.price)}</b> {p.originalPrice && <s className="text-neutral-500">{money(p.originalPrice)}</s>}</p>
const Card = ({ p }) => <Link to={'/product/' + p.id} className="group">
  <div className="overflow-hidden rounded-xl"><img src={p.images[0]} alt={p.name} loading="lazy" className="aspect-[4/5] w-full object-cover transition group-hover:scale-105" /></div>
  <h3 className="mt-3">{p.name}</h3><Price p={p} />{!p.inStock && <p className="text-sm text-red-700">Out of stock</p>}
</Link>
const Grid = ({ list }) => <div className="grid-p">{list.map((p) => <Card key={p.id} p={p} />)}</div>
const Empty = ({ text }) => <div className="py-16 text-center"><p className="mb-6">{text}</p><Link className="btn" to="/shop">Browse products</Link></div>
export const NotFound = () => <Empty text="This page does not exist." />

export const Home = () => <div className="space-y-20">
  <section className="grid items-center gap-8 md:grid-cols-2">
    <div><h1 className="md:!text-7xl">Good things for every day.</h1><p className="mb-8 max-w-md text-lg">Clothing, home pieces and desk essentials. Order online, pay when it arrives.</p><Link to="/shop" className="btn">Shop all products</Link></div>
    {PRODUCTS[0] && <img src={PRODUCTS[0].images[0]} alt={PRODUCTS[0].name} className="max-h-[32rem] w-full rounded-3xl object-cover" />}
  </section>
  <section><h2>Featured products</h2><Grid list={PRODUCTS.filter((p) => p.featured)} /></section>
  <section><h2>Shop by category</h2><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{CATEGORIES.map((c) => <Link key={c} to={'/shop?category=' + encodeURIComponent(c)} className="rounded-xl border border-neutral-300 p-6 text-lg hover:border-accent hover:text-accent">{c}</Link>)}</div></section>
  <section><h2>Why choose us</h2><div className="grid gap-6 md:grid-cols-3">{[['Cash on delivery', 'Pay when your order reaches you.'], ['Order on WhatsApp', 'Confirm details directly with the store.'], ['Clear prices', 'Your product total is shown before you order.']].map(([t, d]) => <div key={t}><h3>{t}</h3><p className="text-neutral-600">{d}</p></div>)}</div></section>
  <section><h2>Sample testimonials (not real customers)</h2><div className="grid gap-4 md:grid-cols-3">{['Sample: ordering was quick and simple.', 'Sample: the item matched its description.', 'Sample: helpful replies on WhatsApp.'].map((t) => <blockquote key={t} className="rounded-xl bg-neutral-100 p-6">{t}</blockquote>)}</div></section>
</div>

export function Shop() {
  const [params, setParams] = useSearchParams()
  const get = (k) => params.get(k) || ''
  const set = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }
  const q = get('q').toLowerCase(), cat = get('category'), max = Number(get('max')), sort = get('sort') || 'newest'
  const list = PRODUCTS.filter((p) => (p.name + ' ' + p.description + ' ' + p.category).toLowerCase().includes(q) && (!cat || p.category === cat) && (!max || p.price <= max) && (!get('stock') || p.inStock))
    .sort((a, b) => sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : b.added.localeCompare(a.added))
  return <><h1>All products</h1>
    <div className="mb-8 grid gap-3 md:grid-cols-5">
      <input className="field" aria-label="Search" placeholder="Search" value={get('q')} onChange={(e) => set('q', e.target.value)} />
      <select className="field" aria-label="Category" value={cat} onChange={(e) => set('category', e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      <input className="field" type="number" min="0" aria-label="Maximum price" placeholder="Max price" value={get('max')} onChange={(e) => set('max', e.target.value)} />
      <select className="field" aria-label="Sort" value={sort} onChange={(e) => set('sort', e.target.value)}><option value="newest">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      <label className="flex items-center gap-2"><input type="checkbox" checked={!!get('stock')} onChange={(e) => set('stock', e.target.checked ? '1' : '')} />In stock only</label>
    </div>
    {list.length ? <Grid list={list} /> : <div className="py-16 text-center"><p className="mb-6">No products match these filters.</p><button className="btn" onClick={() => setParams({})}>Clear filters</button></div>}
  </>
}

export function Product() {
  const p = PRODUCTS.find((x) => x.id === useParams().id)
  const { add } = useCart()
  const [img, setImg] = useState(0), [variant, setVariant] = useState(''), [qty, setQty] = useState(1), [msg, setMsg] = useState('')
  if (!p) return <Empty text="Product not found." />
  const submit = (e) => { e.preventDefault(); add(p.id, variant, qty); setMsg('Added to cart.') }
  return <div className="grid gap-8 md:grid-cols-2">
    <div><img src={p.images[img]} alt={p.name} className="aspect-[4/5] w-full rounded-2xl object-cover" />
      <div className="mt-3 flex gap-3">{p.images.map((s, i) => <button key={i} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`} aria-pressed={i === img} className={'w-20 overflow-hidden rounded-lg border-2 ' + (i === img ? 'border-accent' : 'border-transparent')}><img src={s} alt="" /></button>)}</div></div>
    <form onSubmit={submit} className="space-y-4"><h1>{p.name}</h1><Price p={p} /><p>{p.description}</p><p className="text-sm text-neutral-500">Sample product and placeholder price.</p>
      {p.variants && <label className="block">{p.variants.name}<select required className="field" value={variant} onChange={(e) => setVariant(e.target.value)}><option value="">Choose</option>{p.variants.options.map((o) => <option key={o}>{o}</option>)}</select></label>}
      <label className="block">Quantity<input className="field" type="number" min="1" max="99" required value={qty} onChange={(e) => setQty(e.target.value === '' ? '' : Number(e.target.value))} /></label>
      <button className="btn" disabled={!p.inStock}>{p.inStock ? 'Add to cart' : 'Out of stock'}</button>
      <p role="status">{msg} {msg && <Link className="text-accent underline" to="/cart">View cart</Link>}</p>
    </form>
  </div>
}

const FIELDS = [['name', 'Full name', 'name'], ['phone', 'Phone number', 'tel'], ['address', 'Full delivery address', 'street-address'], ['city', 'City / Governorate', 'address-level1']]
export function Cart() {
  const { items, setQty, remove, clear, total } = useCart()
  const [shippingFee, setShippingFee] = useState(null)
  const [shippingError, setShippingError] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/store-settings')
      .then((res) => {
        if (!res.ok) throw new Error('Could not load shipping fee')
        return res.json()
      })
      .then((data) => { if (active) setShippingFee(Number(data.shippingFee)) })
      .catch(() => { if (active) setShippingError(true) })
    return () => { active = false }
  }, [])
  const [form, setForm] = useState({ name: '', phone: '', address: '', city: '', email: '', notes: '', paymentMethod: 'COD' })
  const [errors, setErrors] = useState({})
  const [order, setOrder] = useState(null)
  const [busy, setBusy] = useState(false)
  const number = STORE.whatsapp.replace(/\D/g, '')
  if (order) return <div className="py-16 text-center"><h1>Order received</h1><p>Your order number is <b>{order.orderNumber}</b></p><p className="mb-2">Total: {money(order.total)}</p>
    <p className="mb-6">
      {order.paymentMethod === 'COD'
        ? 'Payment: Cash on delivery.'
        : 'Payment: Awaiting transfer and merchant verification.'}
    </p>
    {order.paymentMethod === 'INSTAPAY' && <div className="mx-auto mb-6 max-w-md rounded-xl border p-5 text-left">
      <h2 className="font-semibold">InstaPay / Bank transfer</h2>
      <p>Transfer address: {STORE.payments.instapay.address || 'Please contact the store for transfer details.'}</p>
      {STORE.payments.instapay.accountName && <p>Account name: {STORE.payments.instapay.accountName}</p>}
      <p className="mt-2 text-sm">Use your order number as the transfer reference: {order.orderNumber}</p>
      <p className="text-sm text-neutral-600">Your payment will remain pending until the store verifies the transfer.</p>
    </div>}
    {order.paymentMethod === 'WALLET' && <div className="mx-auto mb-6 max-w-md rounded-xl border p-5 text-left">
      <h2 className="font-semibold">Mobile wallet transfer</h2>
      {STORE.payments.wallet.provider && <p>Provider: {STORE.payments.wallet.provider}</p>}
      <p>Wallet number: {STORE.payments.wallet.number || 'Please contact the store for wallet details.'}</p>
      <p className="mt-2 text-sm">Use your order number as the transfer reference: {order.orderNumber}</p>
      <p className="text-sm text-neutral-600">Your payment will remain pending until the store verifies the transfer.</p>
    </div>}
    {number && <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${number}?text=${encodeURIComponent('Hello, my order number is ' + order.orderNumber)}`}>Contact us on WhatsApp</a>}</div>
  if (!items.length) return <Empty text="Your cart is empty." />
  const submit = async (e) => {
    e.preventDefault(); setErrors({}); setBusy(true)
    const { name, ...rest } = form
    try {
      const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...rest, fullName: name, items: items.map((i) => ({ productId: i.product.dbId, quantity: i.qty, variant: i.variant || undefined })) }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setOrder({ ...data, paymentMethod: form.paymentMethod }); clear()
    } catch (err) {
      setErrors({ store: err.message && !(err instanceof TypeError || err instanceof SyntaxError) ? err.message : 'We could not confirm your order. Contact the store before trying again.' })
    } finally { setBusy(false) }
  }
  return <div className="grid gap-12 md:grid-cols-2">
    <section><h1>Your cart</h1>
      {items.map((i) => <div key={i.id + i.variant} className="flex gap-4 border-b border-neutral-200 py-4">
        <img src={i.product.images[0]} alt="" className="w-20 self-start rounded-lg" />
        <div className="flex-1"><Link to={'/product/' + i.id}>{i.product.name}</Link><p className="text-sm">{i.variant}</p><p>{money(i.qty * i.product.price)}</p>
          <input className="field !w-20" type="number" min="1" max="99" value={i.qty} aria-label={'Quantity of ' + i.product.name} onChange={(e) => { setQty(i, Number(e.target.value)) }} />
          <button className="ml-4 underline" onClick={() => { remove(i) }}>Remove</button></div>
      </div>)}
      <div className="mt-4 space-y-2 border-t pt-4">
        <p className="flex justify-between"><span>Subtotal</span><b>{money(total)}</b></p>
        <p className="flex justify-between"><span>Shipping fee</span><b>{shippingFee === null ? (shippingError ? 'Unavailable' : 'Loading...') : money(shippingFee)}</b></p>
        {shippingFee !== null && <p className="flex justify-between text-xl"><span>Total</span><b>{money(total + shippingFee)}</b></p>}
      </div>
    </section>
    <form onSubmit={submit} noValidate className="space-y-4"><h2>Delivery details</h2>
      {FIELDS.map(([k, label, ac]) => <label key={k} className="block">{label}<input className="field" autoComplete={ac} value={form[k]} aria-invalid={!!errors[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />{errors[k] && <span role="alert" className="text-sm text-red-700">{errors[k]}</span>}</label>)}
      <div className="space-y-3">
        <h3 className="font-semibold">Payment method</h3>
        {[
          ...(STORE.payments.cod.enabled ? [['COD', 'Cash on delivery']] : []),
          ...(STORE.payments.instapay.enabled ? [['INSTAPAY', 'InstaPay / Bank transfer']] : []),
          ...(STORE.payments.wallet.enabled ? [['WALLET', 'Mobile wallet (Vodafone Cash etc.)']] : []),
        ].map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 rounded-lg border p-3">
            <input type="radio" name="paymentMethod" value={value}
              checked={form.paymentMethod === value}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} />
            {label}
          </label>
        ))}
        <label className="flex items-center gap-2 rounded-lg border p-3 text-neutral-400">
          <input type="radio" disabled />
          Cards (Visa / Mastercard) - Coming soon
        </label>
      </div>
      <label className="block">Email (optional)<input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="block">Notes (optional)<textarea className="field" maxLength="500" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Placing orderâ€¦' : 'Place order'}</button>
      {errors.store && <p role="alert" className="text-red-700">{errors.store}</p>}
    </form>
  </div>
}

// Edit these texts to match how your store really works.
const INFO = {
  about: ['About us', ['Sample text: we are a small online store offering everyday products.', 'Replace this with your story, who you are and where you ship from.']],
  contact: ['Contact us', ['Questions about a product or an order? Message us.']],
  privacy: ['Privacy policy', ['Sample policy. Review it before launch.', 'Your cart is saved in this browser. Your checkout details are saved in the storeâ€™s database with your order. Messages you send on WhatsApp are handled under WhatsAppâ€™s terms.', 'The store uses the details you send to prepare and deliver your order. Contact us to ask for them to be deleted.', 'Fonts load from Google Fonts, which receives your IP address.']],
  shipping: ['Shipping and returns', ['Sample policy. Set your own terms and check local consumer law.', 'Any delivery fee is included in your order total.', 'Ask for a return within 14 days of delivery. Items should be unused and in their original packaging.']],
}
export function Info({ page }) {
  const [title, text] = INFO[page], number = STORE.whatsapp.replace(/\D/g, '')
  return <article className="max-w-2xl space-y-4"><h1>{title}</h1>{text.map((t) => <p key={t}>{t}</p>)}
    {page === 'contact' && <>{number && <a className="btn" href={'https://wa.me/' + number} target="_blank" rel="noreferrer">Message on WhatsApp</a>}{STORE.email && <p><a href={'mailto:' + STORE.email}>{STORE.email}</a></p>}{!number && !STORE.email && <p>Contact details have not been added yet.</p>}</>}
  </article>
}
