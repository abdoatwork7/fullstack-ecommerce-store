import { useCallback, useEffect, useState } from 'react'
import { Routes, Route, Link, NavLink, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom'
import { STORE, money } from './config'

async function api(path, method = 'GET', body) {
  const res = await fetch('/api/admin' + path, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const data = res.status === 204 ? null : await res.json().catch(() => ({}))
  if (res.status === 401 && path !== '/login') location.hash = '#/admin/login'
  if (!res.ok) throw new Error(data?.error || 'Request failed. Check that the API is running.')
  return data
}
function useLoad(path) {
  const [data, setData] = useState(), [error, setError] = useState('')
  const reload = useCallback(() => api(path).then((d) => { setData(d); setError('') }, (e) => setError(e.message)), [path])
  useEffect(() => { reload() }, [reload])
  return { data, error, reload }
}
const State = ({ error, data }) => error ? <p role="alert" className="text-red-700">{error}</p> : !data && <p role="status">Loading…</p>
const Table = ({ head, rows }) => rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
  <thead><tr>{head.map((h) => <th key={h} className="border-b p-2">{h}</th>)}</tr></thead>
  <tbody>{rows.map(([key, ...cells]) => <tr key={key} className="border-b border-neutral-200">{cells.map((c, i) => <td key={i} className="p-2">{c}</td>)}</tr>)}</tbody></table></div> : <p>Nothing to show.</p>
const A = (p) => <Link className="text-accent underline" {...p} />
const orderRows = (list) => list.map((o) => [o.id, <A to={'/admin/orders/' + o.id}>{o.orderNumber}</A>, o.customer.fullName, o.status, o.paymentStatus, money(o.total)])
const ORDER_HEAD = ['Order', 'Customer', 'Status', 'Payment', 'Total']

function Login() {
  const go = useNavigate()
  const [error, setError] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    try { await api('/login', 'POST', Object.fromEntries(new FormData(e.target))); go('/admin') } catch (err) { setError(err.message) }
  }
  return <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 px-4 py-20"><h1>Admin sign in</h1>
    <label className="block">Username<input name="username" className="field" autoComplete="username" required /></label>
    <label className="block">Password<input name="password" type="password" className="field" autoComplete="current-password" required /></label>
    {error && <p role="alert" className="text-red-700">{error}</p>}<button className="btn">Sign in</button></form>
}

function Overview() {
  const { data, error } = useLoad('/dashboard')
  return <><h1>Overview</h1><State data={data} error={error} />{data && <>
    <div className="mb-10 grid grid-cols-2 gap-3 md:grid-cols-4">{[['Total orders', data.orders], ['Pending orders', data.pending], ['Active products', data.products], ['Paid revenue', money(data.revenue)]].map(([t, v]) => <div key={t} className="rounded-xl border border-neutral-300 p-4"><p className="text-sm">{t}</p><b className="text-2xl">{v}</b></div>)}</div>
    <h2>Recent orders</h2><Table head={ORDER_HEAD} rows={orderRows(data.recent)} /></>}</>
}

function Products() {
  const { data, error, reload } = useLoad('/products')
  const [q, setQ] = useState(''), [problem, setProblem] = useState('')
  const toggle = async (p) => {
    if (p.isActive && !window.confirm(`Hide ${p.name} from the store?`)) return
    try { p.isActive ? await api('/products/' + p.id, 'DELETE') : await api('/products/' + p.id, 'PUT', { ...p, isActive: true }); await reload() } catch (e) { setProblem(e.message) }
  }
  return <><h1>Products</h1><div className="mb-4 flex gap-3"><input className="field" placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} /><Link className="btn whitespace-nowrap" to="/admin/products/new">Add product</Link></div>
    <State data={data} error={error || problem} />{data && <Table head={['Name', 'Category', 'Price', 'Stock', 'Status', 'Actions']} rows={data.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).map((p) => [p.id, p.name + (p.featured ? ' ★' : ''), p.category.name, money(p.price), p.stockQuantity, p.isActive ? 'Active' : 'Hidden',
      <span className="flex gap-3"><A to={'/admin/products/' + p.id}>Edit</A><button className="underline" onClick={() => toggle(p)}>{p.isActive ? 'Deactivate' : 'Reactivate'}</button></span>])} />}</>
}

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)
function ProductForm() {
  const { id } = useParams()
  const products = useLoad('/products'), categories = useLoad('/categories')
  const go = useNavigate()
  const [problem, setProblem] = useState('')
  const p = id ? products.data?.find((x) => x.id === Number(id)) : { images: [], variantOptions: [], isActive: true, stockQuantity: 0 }
  if (!products.data || !categories.data) return <State error={products.error || categories.error} />
  if (!p) return <p>Product not found.</p>
  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const body = { ...f, slug: f.slug || slugify(f.name), price: Number(f.price), compareAtPrice: f.compareAtPrice ? Number(f.compareAtPrice) : null, stockQuantity: Number(f.stockQuantity), categoryId: Number(f.categoryId), images: lines(f.images), variantName: f.variantName || null, variantOptions: lines(f.variantOptions), featured: 'featured' in f, isActive: 'isActive' in f, updatedAt: p.updatedAt }
    try { await api(id ? '/products/' + id : '/products', id ? 'PUT' : 'POST', body); go('/admin/products') } catch (err) { setProblem(err.message) }
  }
  const input = (name, label, extra) => <label className="block">{label}<input name={name} className="field" defaultValue={p[name] ?? ''} {...extra} /></label>
  const area = (name, label, value, extra) => <label className="block">{label}<textarea name={name} rows="3" className="field" defaultValue={value} {...extra} /></label>
  return <form onSubmit={submit} className="max-w-xl space-y-4"><h1>{id ? 'Edit product' : 'Add product'}</h1>
    {input('name', 'Name', { required: true })}{input('slug', 'URL slug (optional, a-z, 0-9, hyphens; required for Arabic names)')}{area('description', 'Description', p.description, { required: true })}
    {input('price', 'Price', { type: 'number', min: 1, required: true })}{input('compareAtPrice', 'Original price (optional)', { type: 'number', min: 1 })}{input('stockQuantity', 'Stock', { type: 'number', min: 0, required: true })}
    <label className="block">Category<select name="categoryId" className="field" defaultValue={p.categoryId ?? ''} required><option value="">Choose</option>{categories.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {area('images', 'Images, one per line (https://… or images/file.jpg)', p.images.join('\n'))}
    {input('variantName', 'Option name, e.g. Size (optional)')}{area('variantOptions', 'Options, one per line', p.variantOptions.join('\n'))}
    {[['featured', 'Featured'], ['isActive', 'Visible in store']].map(([n, t]) => <label key={n} className="flex gap-2"><input type="checkbox" name={n} defaultChecked={p[n]} />{t}</label>)}
    {problem && <p role="alert" className="text-red-700">{problem}</p>}<button className="btn">Save product</button></form>
}

function Categories() {
  const { data, error, reload } = useLoad('/categories')
  const [edit, setEdit] = useState({}), [problem, setProblem] = useState('')
  const run = async (fn) => { try { await fn(); setProblem(''); setEdit({}); await reload() } catch (e) { setProblem(e.message) } }
  const submit = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    run(async () => { await api(edit.id ? '/categories/' + edit.id : '/categories', edit.id ? 'PUT' : 'POST', { ...f, slug: f.slug || slugify(f.name), image: f.image || null }); e.target.reset() })
  }
  return <><h1>Categories</h1>
    <form key={edit.id || 'new'} onSubmit={submit} className="mb-8 grid gap-3 md:grid-cols-5">{['name', 'slug', 'description', 'image'].map((n) => <input key={n} name={n} className="field" aria-label={n} placeholder={n} defaultValue={edit[n] ?? ''} required={n === 'name'} />)}<button className="btn">{edit.id ? 'Save' : 'Add'}</button></form>
    <State data={data} error={error || problem} />{data && <Table head={['Name', 'Slug', 'Actions']} rows={data.map((c) => [c.id, c.name, c.slug, <span className="flex gap-3"><button className="underline" onClick={() => setEdit(c)}>Edit</button><button className="underline" onClick={() => window.confirm(`Delete ${c.name}?`) && run(() => api('/categories/' + c.id, 'DELETE'))}>Delete</button></span>])} />}</>
}

const STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED']
function Orders() {
  const [q, setQ] = useState(''), [status, setStatus] = useState('')
  const { data, error } = useLoad('/orders?' + new URLSearchParams({ ...(q && { q }), ...(status && { status }) }))
  return <><h1>Orders</h1><div className="mb-4 flex gap-3"><input className="field" placeholder="Order number, name or phone" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} />
    <select className="field !w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
    <State data={data} error={error} />{data && <Table head={ORDER_HEAD} rows={orderRows(data)} />}</>
}

function Order() {
  const { data: o, error, reload } = useLoad('/orders/' + useParams().id)
  const [problem, setProblem] = useState('')
  const update = async (status, cashCollected) => {
    if ((status === 'CANCELLED' || cashCollected) && !window.confirm('This cannot be undone. Continue?')) return
    try { await api(`/orders/${o.id}/status`, 'PATCH', { status, cashCollected }); setProblem(''); await reload() } catch (e) { setProblem(e.message) }
  }
  const confirmTransfer = async () => {
    if (!window.confirm('Confirm that the transfer was actually received and verified?')) return
    try {
      await api(`/orders/${o.id}/payment`, 'PATCH', {})
      setProblem('')
      await reload()
    } catch (e) { setProblem(e.message) }
  }
  if (!o) return <State error={error} />
  const locked = o.status === 'CANCELLED' || o.paymentStatus === 'PAID'
  const isTransfer = ['INSTAPAY', 'WALLET'].includes(o.paymentMethod)
  return <div className="space-y-5"><h1>{o.orderNumber}</h1>
    <p>{o.customer.fullName}<br />{o.customer.phone}<br />{o.customer.email}<br />{o.customer.address}, {o.customer.city}</p>{o.notes && <p>Notes: {o.notes}</p>}
    <Table head={['Product', 'Quantity', 'Unit price', 'Total']} rows={o.items.map((i) => [i.id, i.productName + (i.variant ? ` (${i.variant})` : ''), i.quantity, money(i.unitPrice), money(i.totalPrice)])} />
    <p>Subtotal: {money(o.subtotal)}<br />Shipping: {money(o.shippingFee)}<br /><b>Total: {money(o.total)}</b><br />Payment: {o.paymentMethod}, {o.paymentStatus}</p>
    <label className="block">Status<select className="field max-w-xs" value={o.status} disabled={locked} onChange={(e) => update(e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
    {!locked && isTransfer && <button className="btn" onClick={confirmTransfer}>Confirm payment received</button>}
    {!locked && o.paymentMethod === 'COD' && o.status === 'DELIVERED' && <button className="btn" onClick={() => update('DELIVERED', true)}>Record cash collected</button>}
    {problem && <p role="alert" className="text-red-700">{problem}</p>}</div>
}
// Read only: these values live in src/config.js and backend/.env.
const Settings = () => <><h1>Store settings</h1><p className="mb-4">Edit these in src/config.js. The delivery fee is SHIPPING_FEE in backend/.env.</p>
  <Table head={['Setting', 'Value']} rows={['name', 'logo', 'whatsapp', 'email', 'currency', 'announcement'].map((k) => [k, k, STORE[k] || 'Not set'])} /></>

function Panel() {
  const go = useNavigate()
  const { pathname } = useLocation()
  const [ok, setOk] = useState(false), [error, setError] = useState('')
  useEffect(() => { api('/dashboard').then(() => setOk(true), (e) => setError(e.message)) }, [pathname])
  const logout = async () => { try { await api('/logout', 'POST'); go('/admin/login') } catch (e) { setError(e.message) } }
  if (!ok) return <div className="wrap py-10"><State error={error} /></div>
  return <div className="wrap py-6">
    <nav className="mb-8 flex flex-wrap gap-5 border-b border-neutral-200 pb-4">{[['', 'Overview'], ['/products', 'Products'], ['/categories', 'Categories'], ['/orders', 'Orders'], ['/settings', 'Settings']].map(([to, t]) => <NavLink key={t} end={!to} to={'/admin' + to} className={({ isActive }) => isActive ? 'text-accent' : ''}>{t}</NavLink>)}<button className="ml-auto underline" onClick={logout}>Log out</button></nav>
    <Routes>
      <Route index element={<Overview />} />
      <Route path="products" element={<Products />} />
      <Route path="products/new" element={<ProductForm key="new" />} />
      <Route path="products/:id" element={<ProductForm />} />
      <Route path="categories" element={<Categories />} />
      <Route path="orders" element={<Orders />} />
      <Route path="orders/:id" element={<Order />} />
      <Route path="settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/admin" />} />
    </Routes>
  </div>
}
export default function Admin() {
  return <Routes><Route path="login" element={<Login />} /><Route path="*" element={<Panel />} /></Routes>
}
