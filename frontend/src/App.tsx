import {
  Building2,
  ClipboardList,
  Coins,
  HandHeart,
  Home,
  LayoutDashboard,
  MessagesSquare,
  FileText,
  KeyRound,
  Palette,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
  UsersRound,
} from 'lucide-react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppShell, type EspacioItem, type NavItem } from '@/design-system'
import { ESPACIOS, espacioDeRuta, espaciosDe, type Espacio } from '@/features/espacios/espacios'
import { AuditoriaPage } from '@/features/auditoria/auditoria-page'
import { ConfigPage } from '@/features/config/config-page'
import { AccountPage } from '@/features/auth/account-page'
import { ActivatePage } from '@/features/auth/activate-page'
import { InvitePage } from '@/features/auth/invite-page'
import { LoginPage } from '@/features/auth/login-page'
import { RecoveryPage } from '@/features/auth/recovery-page'
import { RequireAuth } from '@/features/auth/require-auth'
import { ServirPage } from '@/features/unidades/servir-page'
import { UnidadPage } from '@/features/unidades/unidad-page'
import { UnidadesPage } from '@/features/unidades/unidades-page'
import { AvisoPendiente } from '@/features/auth/aviso-pendiente'
import { AvisoPrivacidadPage } from '@/features/auth/aviso-privacidad-page'
import { PermisosPage } from '@/features/auth/permisos-page'
import { DisenadorPage } from '@/features/formularios/disenador-page'
import { FormulariosPage } from '@/features/formularios/formularios-page'
import { RolesEquipoPage } from '@/features/equipos/roles-equipo-page'
import { RolesPage } from '@/features/auth/roles-page'
import { useAuth } from '@/features/auth/use-auth'
import { DesignPage } from '@/features/design/design-page'
import { UnirsePage } from '@/features/grupos/unirse-page'
import { EstudiosPage } from '@/features/grupos/estudios-page'
import { ListaSinConexionPage } from '@/features/grupos/lista-sin-conexion-page'
import { GrupoPage } from '@/features/grupos/grupo-page'
import { GruposPage } from '@/features/grupos/grupos-page'
import { OfrendasPage } from '@/features/grupos/ofrendas-page'
import { ReunionPage } from '@/features/grupos/reunion-page'
import { SyncBanner } from '@/features/offline/sync-banner'
import { FormularioPage } from '@/features/peticiones/formulario-page'
import { PeticionesPage } from '@/features/peticiones/peticiones-page'
import { HomePage } from '@/features/home/home-page'
import { NuevaPersonaPage } from '@/features/personas/nueva-persona-page'
import { PersonaPage } from '@/features/personas/persona-page'
import { PersonasPage } from '@/features/personas/personas-page'

function PrivateLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const can = (permiso: string) => !!user?.permisos.includes(permiso)
  const espacios = espaciosDe(user?.permisos)
  const actual = espacioDeRuta(pathname, espacios)
  const administra = espacios.includes('admin')
  // Las herramientas de uso mixto viven en Administración si se tiene; si no, en Grupos.
  const mixtas: NavItem[] = [
    ...(can('ofrendas.acceso')
      ? [{ to: '/ofrendas', label: 'Ofrendas', icon: Coins, module: 'grupos' as const }]
      : []),
    ...(can('usuarios.invitar') ? [{ to: '/invitar', label: 'Invitar', icon: UserPlus }] : []),
  ]
  const navPorEspacio: Record<Espacio, NavItem[]> = {
    comunidad: [
      { to: '/', label: 'Inicio', icon: Home },
      { to: '/peticiones/formulario', label: 'Orar', icon: HandHeart, module: 'grupos' },
      { to: '/cuenta', label: 'Mi cuenta', icon: UserCog },
    ],
    grupos: [
      { to: '/grupos', label: 'Mis grupos', icon: UsersRound, module: 'grupos' },
      { to: '/ministerios', label: 'Ministerios', icon: Building2, module: 'grupos' },
      { to: '/peticiones', label: 'Peticiones', icon: HandHeart, module: 'grupos' },
      ...(administra ? [] : mixtas),
    ],
    admin: [
      ...(can('personas.ver')
        ? [{ to: '/personas', label: 'Personas', icon: Users, module: 'admin' as const, group: 'Catálogos' }]
        : []),
      ...mixtas.map((m) => ({ ...m, group: 'Operación' })),
      ...(can('roles.gestionar')
        ? [{ to: '/roles', label: 'Roles', icon: ShieldCheck, module: 'admin' as const, group: 'Sistema' }]
        : []),
      ...(can('roles.administrar')
        ? [{ to: '/permisos', label: 'Permisos', icon: KeyRound, module: 'admin' as const, group: 'Sistema' }]
        : []),
      ...(can('formularios.gestionar')
        ? [{ to: '/formularios', label: 'Formularios', icon: ClipboardList, module: 'admin' as const, group: 'Sistema' }]
        : []),
      ...(can('config.gestionar')
        ? [{ to: '/aviso-privacidad', label: 'Aviso de privacidad', icon: FileText, module: 'admin' as const, group: 'Sistema' }]
        : []),
      ...(can('bitacora.ver')
        ? [{ to: '/bitacora', label: 'Bitácora', icon: ScrollText, module: 'admin' as const, group: 'Sistema' }]
        : []),
      ...(can('config.gestionar')
        ? [{ to: '/configuracion', label: 'Configuración', icon: Settings, module: 'admin' as const, group: 'Sistema' }]
        : []),
      // Catálogo interno del sistema de diseño: solo para quien administra el sistema
      ...(can('config.gestionar')
        ? [{ to: '/diseno', label: 'Diseño', icon: Palette, group: 'Sistema' }]
        : []),
    ],
  }
  const selector: EspacioItem[] = espacios.map((e) => ({
    to: (e === 'admin' ? navPorEspacio.admin[0]?.to : undefined) ?? ESPACIOS[e].inicio,
    label: ESPACIOS[e].etiqueta,
    activo: e === actual,
    icon: { comunidad: MessagesSquare, grupos: UsersRound, admin: LayoutDashboard }[e],
    items: navPorEspacio[e],
  }))
  // Quien no administra nada no entra a las pantallas de Administración
  if (actual === 'admin' && !administra) return <Navigate to="/" replace />
  return (
    <AppShell
      nav={navPorEspacio[actual]}
      espacios={selector}
      userName={user?.nombre}
      onLogout={() => void logout().then(() => navigate('/login', { replace: true }))}
    >
      <SyncBanner />
      <AvisoPendiente>
        <Outlet />
      </AvisoPendiente>
    </AppShell>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/activar/:token" element={<ActivatePage />} />
      <Route path="/recuperar" element={<RecoveryPage />} />
      <Route path="/unirse/:token" element={<UnirsePage />} />
      <Route path="/servir/:token" element={<ServirPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<PrivateLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/grupos" element={<GruposPage />} />
          <Route path="/grupos/resumen" element={<Navigate to="/" replace />} />
          <Route path="/avisos" element={<Navigate to="/" replace />} />
          <Route path="/grupos/reuniones/:rid" element={<ReunionPage />} />
          <Route path="/grupos/:id/hoy" element={<ListaSinConexionPage />} />
          <Route path="/grupos/:id" element={<GrupoPage />} />
          <Route path="/ofrendas" element={<OfrendasPage />} />
          <Route path="/ministerios" element={<UnidadesPage />} />
          <Route path="/ministerios/:id" element={<UnidadPage />} />
          <Route path="/peticiones" element={<PeticionesPage />} />
          <Route path="/peticiones/formulario" element={<FormularioPage />} />
          <Route path="/estudios" element={<EstudiosPage />} />
          <Route path="/personas" element={<PersonasPage />} />
          <Route path="/personas/nueva" element={<NuevaPersonaPage />} />
          <Route path="/personas/:id" element={<PersonaPage />} />
          <Route path="/bitacora" element={<AuditoriaPage />} />
          <Route path="/configuracion" element={<ConfigPage />} />
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/permisos" element={<PermisosPage />} />
          <Route path="/formularios" element={<FormulariosPage />} />
          <Route path="/formularios/:entidad" element={<DisenadorPage />} />
          <Route path="/aviso-privacidad" element={<AvisoPrivacidadPage />} />
          <Route path="/permisos/equipos" element={<RolesEquipoPage />} />
          <Route path="/invitar" element={<InvitePage />} />
          <Route path="/cuenta" element={<AccountPage />} />
          <Route path="/diseno" element={<DesignPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
