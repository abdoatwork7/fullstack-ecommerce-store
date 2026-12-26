import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { HashRouter, Routes, Route, Link, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { Search, ShoppingBag, Menu, X } from 'lucide-react'
import { CartProvider, useCart } from './cart'
import { STORE } from './config'
import { Home, Shop, Product, Cart, Info, NotFound } from './pages'
import './index.css'
import Admin from './admin'
import { loadProducts } from './products'

const NAV = [['/', 'Home'], ['/shop', 'Shop'], ['/about', 'About'], ['/contact', 'Contact']]
function Layout() {
  const [open, setOpen] = useState(false)
  const { count } = useCart()
  const go = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); document.title = STORE.name }, [pathname])
  const search = (e) => { e.preventDefault(); go('/shop?q=' + encodeURIComponent(e.target.q.value)); e.target.reset(); setOpen(false) }
  const links = NAV.map(([to, t]) => <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'text-accent' : ''}>{t}</NavLink>)
  const form = (cls) => <form onSubmit={search} role="search" className={cls}><input name="q" className="field" placeholder="Search products" aria-label="Search products" /><button aria-label="Search"><Search /></button></form>
  return <>
    <p className="bg-neutral-950 py-2 text-center text-sm text-white">{STORE.announcement}</p>
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="wrap flex h-16 items-center gap-6">
        <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        <Link to="/" className="mr-auto text-xl font-bold">{STORE.logo ? <img src={STORE.logo} alt={STORE.name} className="h-8" /> : STORE.name}</Link>
        <nav className="hidden gap-6 md:flex">{links}</nav>
        {form('hidden md:flex gap-2 items-center')}
        <Link to="/cart" className="flex gap-1" aria-label={`Cart, ${count} items`}><ShoppingBag />{count}</Link>
      </div>
      {open && <div className="wrap flex flex-col gap-4 pb-4 md:hidden">{form('flex gap-2 items-center')}{links}</div>}
    </header>
    <main className="wrap min-h-[60vh] py-10">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/product/:id" element={<Product key={pathname} />} />
        <Route path="/cart" element={<Cart />} />
        {['about', 'contact', 'privacy', 'shipping'].map((k) => <Route key={k} path={'/' + k} element={<Info page={k} />} />)}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </main>
    <footer className="border-t border-neutral-200 py-10 text-sm">
      <div className="wrap flex flex-wrap gap-x-8 gap-y-3">
        <strong className="mr-auto">{STORE.name}</strong>
        {NAV.slice(1).map(([to, t]) => <Link key={to} to={to}>{t}</Link>)}
        <Link to="/privacy">Privacy policy</Link><Link to="/shipping">Shipping & returns</Link>
        {Object.entries(STORE.social).map(([n, url]) => url ? <a key={n} href={url} target="_blank" rel="noreferrer">{n}</a> : <span key={n} className="text-neutral-400">{n} (add link)</span>)}
      </div>
    </footer>
  </>
}
function Store() {
  const [state, setState] = useState('loading')
  const load = () => { setState('loading'); loadProducts().then(() => setState('ready'), () => setState('error')) }
  useEffect(load, [])
  if (state === 'loading') return <p role="status" className="p-10 text-center">Loading products…</p>
  if (state === 'error') return <div className="p-10 text-center"><p className="mb-4">The store could not load. Check your connection and try again.</p><button className="btn" onClick={load}>Try again</button></div>
  return <CartProvider><Layout /></CartProvider>
}
createRoot(document.getElementById('root')).render(<HashRouter><Routes><Route path="/admin/*" element={<Admin />} /><Route path="*" element={<Store />} /></Routes></HashRouter>)
