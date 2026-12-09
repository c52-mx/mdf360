import { ChevronDown, Ellipsis, LogOut, PanelLeftClose, PanelLeftOpen, X, type LucideIcon } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import type { ModuleKey } from './module'
import { cn } from '@/lib/cn'

/** Ícono del menú: siempre el glifo real. */
function NavIcon({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden className="size-6 shrink-0 opacity-70" />
}

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  module?: ModuleKey
  /** Categoría del menú (ej. «Operación»). Las opciones consecutivas con la misma se agrupan. */
  group?: string
}

/** Un espacio del sitio (Comunidad, Grupos, Administración) para el selector. */
export interface EspacioItem {
  to: string
  label: string
  activo: boolean
  icon?: LucideIcon
  /** Opciones del espacio, para desplegarlas en el menú lateral sin entrar en él. */
  items?: NavItem[]
}

interface AppShellProps {
  nav: NavItem[]
  /** Espacios disponibles para la persona; si hay más de uno se muestra el selector. */
  espacios?: EspacioItem[]
  children: ReactNode
  /** Nombre de quien tiene la sesión abierta; se muestra en la barra superior. */
  userName?: string
  /** Cierra la sesión. Si no se da, la barra superior no muestra el botón. */
  onLogout?: () => void
}

/** Parte el menú en bloques por categoría, conservando el orden. */
function agrupar(items: NavItem[]): { group?: string; items: NavItem[] }[] {
  const bloques: { group?: string; items: NavItem[] }[] = []
  for (const item of items) {
    const ultimo = bloques[bloques.length - 1]
    if (ultimo && ultimo.group === item.group) ultimo.items.push(item)
    else bloques.push({ group: item.group, items: [item] })
  }
  return bloques
}

/** Rutas que tienen otras debajo: solo se marcan cuando se está exactamente en ellas. */
const exacta = (to: string) => to === '/' || to === '/peticiones'

/** Opciones del menú lateral, con sus categorías. La actual lleva color y una barra a la izquierda. */
function ListaMenu({ items }: { items: NavItem[] }) {
  return agrupar(items).map((bloque, i) => (
    <div key={bloque.group ?? `bloque-${i}`} className="flex flex-col gap-1">
      {bloque.group ? (
        <p className="mt-3 px-3 text-sm font-semibold text-muted-foreground">{bloque.group}</p>
      ) : null}
      {bloque.items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={exacta(to)}
          className={({ isActive }) =>
            cn(
              'presionable flex min-h-11 items-center gap-3 rounded-r-control border-l-4 px-3 font-medium',
              isActive
                ? 'border-primary bg-primary-soft font-semibold text-primary'
                : 'border-transparent hover:bg-muted',
            )
          }
        >
          <NavIcon icon={Icon} />
          {label}
        </NavLink>
      ))}
    </div>
  ))
}

/**
 * Menú lateral por espacios: cada uno se despliega con sus opciones. Abre solo el actual; los
 * demás se abren con un toque, sin cambiar de pantalla.
 */
function MenuEspacios({ espacios, nav }: { espacios: EspacioItem[]; nav: NavItem[] }) {
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  return espacios.map((e) => {
    const abierto = abiertos[e.label] ?? e.activo
    const Icono = e.icon
    return (
      <div key={e.label} className="flex flex-col gap-1 border-b border-border pb-2">
        <button
          type="button"
          aria-expanded={abierto}
          onClick={() => setAbiertos((a) => ({ ...a, [e.label]: !abierto }))}
          className={cn(
            'presionable flex h-12 items-center gap-3 rounded-control px-3 text-left font-semibold hover:bg-muted',
            e.activo && 'text-primary',
          )}
        >
          {Icono ? <NavIcon icon={Icono} /> : null}
          {e.label}
          <ChevronDown aria-hidden className={cn('ml-auto size-5 shrink-0', abierto && 'rotate-180')} />
        </button>
        {abierto ? (
          <div className="flex flex-col gap-1 pl-3">
            <ListaMenu items={e.activo ? nav : (e.items ?? [])} />
          </div>
        ) : null}
      </div>
    )
  })
}

/** Selector de espacio del celular: pastillas que se reparten el ancho. */
function SelectorEspacio({ espacios }: { espacios: EspacioItem[] }) {
  if (espacios.length < 2) return null
  return (
    <nav aria-label="Espacios" className="flex gap-1 overflow-x-auto">
      {espacios.map((e) => (
        <Link
          key={e.label}
          to={e.to}
          aria-current={e.activo ? 'page' : undefined}
          className={cn(
            'presionable flex h-11 shrink-0 items-center rounded-full text-sm font-medium',
            'grow justify-center px-2',
            e.activo ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
          )}
        >
          {e.label}
        </Link>
      ))}
    </nav>
  )
}

const CLAVE_MENU = 'mdf360.menu-oculto'
/** En el celular caben 5 opciones. Si hay más: 4 principales y «Más» con el resto. */
const MAX_BARRA = 5

function leerOculto(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU) === '1'
  } catch {
    return false
  }
}

/**
 * Estructura común de todas las pantallas (plantilla de administración):
 * menú lateral en escritorio (se puede ocultar y mostrar), barra inferior en móvil con el menú
 * «Más» cuando hay más opciones de las que caben, y un área de contenido con ancho máximo.
 */
export function AppShell({ nav, espacios, children, userName, onLogout }: AppShellProps) {
  const [oculto, setOculto] = useState(leerOculto)
  const [masAbierto, setMasAbierto] = useState(false)
  const hoja = useRef<HTMLDialogElement>(null)
  const { pathname } = useLocation()

  const alternar = () => {
    setOculto((actual) => {
      try {
        localStorage.setItem(CLAVE_MENU, actual ? '0' : '1')
      } catch {
        // sin almacenamiento: el menú funciona igual, solo no recuerda la preferencia
      }
      return !actual
    })
  }
  const Icono = oculto ? PanelLeftOpen : PanelLeftClose

  const hayMas = nav.length > MAX_BARRA
  const principales = hayMas ? nav.slice(0, MAX_BARRA - 1) : nav
  const resto = hayMas ? nav.slice(MAX_BARRA - 1) : []
  const restoActivo = resto.some((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))

  const abrirMas = () => {
    const d = hoja.current
    if (!d) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
    setMasAbierto(true)
  }
  const cerrarMas = () => {
    const d = hoja.current
    if (!d) return
    if (typeof d.close === 'function') d.close()
    else d.removeAttribute('open')
    setMasAbierto(false)
  }

  const claseBarra = (activo: boolean) =>
    cn(
      'presionable flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs',
      activo ? 'font-medium text-primary' : 'text-muted-foreground',
    )

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {!oculto ? (
        <aside
          id="menu-lateral"
          className="hidden w-64 shrink-0 flex-col gap-2 border-r border-border bg-card p-3 md:flex"
        >
          <img src="/logo.png" alt="Mundo de Fe México" className="mb-3 h-auto w-full px-2" />
          <nav aria-label="Principal" className="flex flex-col gap-2">
            {espacios && espacios.length > 1 ? (
              <MenuEspacios espacios={espacios} nav={nav} />
            ) : (
              <ListaMenu items={nav} />
            )}
          </nav>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 md:px-8">
          <button
            type="button"
            onClick={alternar}
            aria-expanded={!oculto}
            aria-controls="menu-lateral"
            className="presionable hidden h-11 items-center gap-2 rounded-control px-3 font-semibold text-muted-foreground hover:bg-muted hover:text-foreground md:flex"
          >
            <Icono aria-hidden className="size-6" />
            {oculto ? 'Mostrar menú' : 'Ocultar menú'}
          </button>
          <img src="/logo.png" alt="Mundo de Fe México" className="h-8 w-auto min-w-0 object-contain object-left sm:h-9 md:hidden" />
          <div className="flex shrink-0 items-center gap-3">
            {userName ? (
              <span className="hidden max-w-48 truncate font-semibold sm:block">{userName}</span>
            ) : null}
            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="presionable flex h-11 items-center gap-2 whitespace-nowrap rounded-control px-2 font-semibold sm:px-3 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <LogOut aria-hidden className="size-5" />
                Cerrar sesión
              </button>
            ) : null}
          </div>
        </header>
        {espacios && espacios.length > 1 ? (
          <div className="border-b border-border bg-card px-4 py-1 md:hidden">
            <SelectorEspacio espacios={espacios} />
          </div>
        ) : null}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-8">
          {children}
        </main>
      </div>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {principales.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={exacta(to)} className={({ isActive }) => claseBarra(isActive)}>
            <Icon aria-hidden className="size-6" />
            {label}
          </NavLink>
        ))}
        {hayMas ? (
          <button
            type="button"
            onClick={abrirMas}
            aria-haspopup="dialog"
            aria-expanded={masAbierto}
            className={claseBarra(restoActivo)}
          >
            <Ellipsis aria-hidden className="size-6" />
            Más
          </button>
        ) : null}
      </nav>

      {hayMas ? (
        <dialog
          ref={hoja}
          aria-label="Más opciones"
          onClose={() => setMasAbierto(false)}
          onClick={(e) => {
            if (e.target === hoja.current) cerrarMas() // toque en el fondo
          }}
          className="hoja mx-0 mb-0 mt-auto w-full max-w-none rounded-t-card bg-card p-0 text-card-foreground backdrop:bg-foreground/40"
        >
          <div className="flex items-center justify-between px-4 pt-3">
            <span className="font-display text-lg font-bold">Más opciones</span>
            <button
              type="button"
              onClick={cerrarMas}
              aria-label="Cerrar"
              className="presionable flex size-12 items-center justify-center rounded-control hover:bg-muted"
            >
              <X aria-hidden className="size-6" />
            </button>
          </div>
          <nav aria-label="Más opciones" className="flex flex-col px-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {agrupar(resto).map((bloque, i) => (
              <div key={bloque.group ?? `resto-${i}`} className="flex flex-col">
                {bloque.group ? (
                  <p className="mt-2 px-3 text-sm font-medium text-muted-foreground">
                    {bloque.group}
                  </p>
                ) : null}
                {bloque.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={exacta(to)}
                    onClick={cerrarMas}
                    className={({ isActive }) =>
                      cn(
                        'presionable flex h-14 items-center gap-3 rounded-control px-3 text-lg font-medium',
                        isActive ? 'bg-primary-soft text-primary' : 'hover:bg-muted',
                      )
                    }
                  >
                    <NavIcon icon={Icon} />
                    {label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </dialog>
      ) : null}
    </div>
  )
}
