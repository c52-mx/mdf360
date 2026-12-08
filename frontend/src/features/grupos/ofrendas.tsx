import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardDescription,
  CardTitle,
  Field,
  SelectField,
} from '@/design-system'
import { api } from '@/lib/api'
import type { TiposRespuesta } from './ofrendas-types'

export interface Movimiento {
  tipo: 'captura' | 'correccion' | 'aval' | 'recepcion'
  monto: string
  diferencia: string | null
  motivo: string
  por: string
  fecha: string
}

export type Accion = 'firmar' | 'recibir' | 'avalar'

export interface Ofrenda {
  id: number
  /** De un grupo o de la iglesia: cada una se avala en su propia ruta. */
  origen?: 'grupo' | 'iglesia'
  reunion_id?: number
  fecha: string
  grupo: string
  tipo: 'regular' | 'especial' | number
  tipo_display: string
  concepto: string
  monto: string
  /** Lo que contó quien la recibió en la iglesia: es la cifra que queda en finanzas. */
  monto_recibido?: string | null
  estado: 'pendiente' | 'firmada' | 'avalada' | 'diferencia'
  /** En la lista de pendientes: qué le toca hacer a la persona. */
  accion?: Accion
  estado_display: string
  con_diferencia: boolean
  movimientos?: Movimiento[]
}

export const dinero = (valor: string | number) =>
  Number(valor).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })

export const estadoTone = {
  pendiente: 'warning',
  firmada: 'primary',
  avalada: 'success',
  diferencia: 'destructive',
} as const

export const textoAccion: Record<Accion, { titulo: string; boton: string; confirmar: string; ayuda: string }> = {
  firmar: {
    titulo: 'Contar y firmar',
    boton: 'Contar y firmar',
    confirmar: 'Firmar conteo',
    ayuda: 'Tu firma queda guardada con fecha y hora.',
  },
  recibir: {
    titulo: 'Recibir y recontar',
    boton: 'Recibir y recontar',
    confirmar: 'Confirmar recepción',
    ayuda: 'La recepción queda guardada con fecha y hora.',
  },
  avalar: {
    titulo: 'Contar y avalar',
    boton: 'Contar y avalar',
    confirmar: 'Avalar cifra',
    ayuda: 'Tu aval queda guardado con fecha y hora.',
  },
}

/**
 * Conteo con PIN: la segunda firma del grupo, la recepción en la iglesia o el aval de una ofrenda
 * de la iglesia. Muestra la diferencia antes de confirmar; en la firma del grupo no se admite.
 */
export function AvalForm({ ofrenda, onListo }: { ofrenda: Ofrenda; onListo: () => void }) {
  const [contado, setContado] = useState('')
  const [pin, setPin] = useState('')
  const [observacion, setObservacion] = useState('')
  const accion = ofrenda.accion ?? 'avalar'
  const diferencia = contado === '' ? null : Number(contado) - Number(ofrenda.monto)
  const noSePuedeFirmar = accion === 'firmar' && diferencia !== null && diferencia !== 0
  const ruta = `/api/grupos/ofrendas/${ofrenda.origen === 'iglesia' ? 'iglesia/' : ''}${ofrenda.id}/`

  const avalar = useMutation({
    mutationFn: () =>
      api<Ofrenda>(`${ruta}${accion === 'recibir' ? 'recepcion' : 'aval'}/`, {
        method: 'POST',
        body: { monto_contado: contado, credential: pin, ...(accion === 'recibir' ? { observacion } : {}) },
      }),
    onSuccess: () => {
      setPin('')
      setContado('')
      setObservacion('')
      onListo()
    },
  })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    avalar.mutate()
  }

  const avisoDeDiferencia = () => {
    if (diferencia === null) return null
    if (diferencia === 0) return <Alert tone="success">La cifra coincide con la capturada.</Alert>
    const cuanto = `${diferencia > 0 ? 'Sobran' : 'Faltan'} ${dinero(Math.abs(diferencia))} contra lo capturado (${dinero(ofrenda.monto)}).`
    const quePasa = {
      firmar: 'Cuenten de nuevo y, si hace falta, que se corrija la captura antes de firmar.',
      recibir: 'En finanzas quedará tu cifra y se avisará al grupo.',
      avalar: 'La diferencia se registrará.',
    }[accion]
    return (
      <Alert tone="warning">
        {cuanto} {quePasa}
      </Alert>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid max-w-md grid-cols-1 gap-4">
      <Field
        label="Cantidad que contaste"
        inputMode="decimal"
        value={contado}
        onChange={(e) => setContado(e.target.value)}
        required
      />
      {avisoDeDiferencia()}
      {accion === 'recibir' ? (
        <Field label="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
      ) : null}
      <Field
        label="Escribe tu PIN para confirmar"
        type="password"
        autoComplete="current-password"
        hint={textoAccion[accion].ayuda}
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        required
      />
      {avalar.error ? <Alert tone="destructive">{avalar.error.message}</Alert> : null}
      <Button type="submit" size="lg" disabled={avalar.isPending || noSePuedeFirmar}>
        {avalar.isPending ? 'Guardando…' : textoAccion[accion].confirmar}
      </Button>
    </form>
  )
}

/** Una línea del historial: quién firmó, recibió o corrigió. */
function historia(m: Movimiento) {
  if (m.tipo === 'aval') return `Firmada por ${m.por}: contó ${dinero(m.monto)}`
  if (m.tipo === 'recepcion')
    return `Recibida por ${m.por}: contó ${dinero(m.monto)}${m.motivo ? `. ${m.motivo}` : ''}`
  return `Corregida por ${m.por}: ${m.motivo}`
}

interface Respuesta {
  ofrendas: Ofrenda[]
  puede_capturar: boolean
  puede_avalar: boolean
}

/** Ofrendas de una reunión: consulta para quien tenga permiso y captura/corrección para el Secretario. */
export function OfrendasReunion({ reunionId, titulo = 'Ofrendas' }: { reunionId: number; titulo?: string }) {
  const queryClient = useQueryClient()
  const clave = ['ofrendas', reunionId]
  const datos = useQuery({
    queryKey: clave,
    queryFn: () => api<Respuesta>(`/api/grupos/reuniones/${reunionId}/ofrendas/`),
    retry: false,
  })
  const tipos = useQuery({
    queryKey: ['ofrendas-tipos', 'grupo'],
    queryFn: () => api<TiposRespuesta>('/api/grupos/ofrendas/tipos/?para=grupo'),
    enabled: datos.data?.puede_capturar === true,
  })
  const disponibles = (tipos.data?.tipos ?? []).filter((t) => t.activo)
  const [elegido, setElegido] = useState('')
  const tipoActual = disponibles.find((t) => String(t.id) === elegido) ?? disponibles[0]
  const [concepto, setConcepto] = useState('')
  const [monto, setMonto] = useState('')
  const [corrigiendo, setCorrigiendo] = useState<number | null>(null)
  const [nuevoMonto, setNuevoMonto] = useState('')
  const [motivo, setMotivo] = useState('')
  const refrescar = () => queryClient.invalidateQueries({ queryKey: ['ofrendas'] })

  const capturar = useMutation({
    mutationFn: () =>
      api(`/api/grupos/reuniones/${reunionId}/ofrendas/`, {
        method: 'POST',
        body: tipoActual ? { tipo_ofrenda: tipoActual.id, concepto, monto } : { tipo: 'regular', concepto, monto },
      }),
    onSuccess: () => {
      setMonto('')
      setConcepto('')
      void refrescar()
    },
  })
  const corregir = useMutation({
    mutationFn: (id: number) =>
      api(`/api/grupos/ofrendas/${id}/`, { method: 'PATCH', body: { monto: nuevoMonto, motivo } }),
    onSuccess: () => {
      setCorrigiendo(null)
      setNuevoMonto('')
      setMotivo('')
      void refrescar()
    },
  })

  if (datos.isError || !datos.data) return null // sin permiso para ver finanzas de este grupo
  const { ofrendas, puede_capturar: puedeCapturar } = datos.data

  const onCapturar = (e: FormEvent) => {
    e.preventDefault()
    capturar.mutate()
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{titulo}</CardTitle>
      {ofrendas.some((o) => o.estado === 'diferencia') ? (
        <Alert tone="destructive">
          Al recontar en la iglesia la cifra no coincidió con la del grupo. En finanzas queda la del
          recuento.
        </Alert>
      ) : null}
      {ofrendas.length === 0 ? <CardDescription>Aún no se captura la ofrenda de esta reunión.</CardDescription> : null}
      <ul className="flex flex-col gap-3">
        {ofrendas.map((o) => (
          <li key={o.id} className="flex flex-col gap-2 rounded-control border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                {o.tipo_display}
                {o.concepto ? ` · ${o.concepto}` : ''}
              </span>
              <span className="font-display text-xl font-bold">{dinero(o.monto_recibido ?? o.monto)}</span>
            </div>
            <Badge tone={estadoTone[o.estado]}>{o.estado_display}</Badge>
            {o.estado === 'diferencia' ? <CardDescription>El grupo capturó {dinero(o.monto)}.</CardDescription> : null}
            {o.movimientos
              ?.filter((m) => m.tipo !== 'captura')
              .map((m, i) => <CardDescription key={i}>{historia(m)}</CardDescription>)}
            {puedeCapturar && (o.estado === 'pendiente' || o.estado === 'firmada') ? (
              corrigiendo === o.id ? (
                <div className="grid max-w-md grid-cols-1 gap-3">
                  <Field label="Monto correcto" inputMode="decimal" value={nuevoMonto} onChange={(e) => setNuevoMonto(e.target.value)} />
                  <Field label="Motivo de la corrección" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                  {corregir.error ? <Alert tone="destructive">{corregir.error.message}</Alert> : null}
                  <div className="flex gap-3">
                    <Button type="button" onClick={() => corregir.mutate(o.id)} disabled={corregir.isPending}>
                      Guardar corrección
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setCorrigiendo(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <Button type="button" size="sm" variant="outline" onClick={() => setCorrigiendo(o.id)}>
                    Corregir
                  </Button>
                </div>
              )
            ) : null}
          </li>
        ))}
      </ul>

      {puedeCapturar ? (
        <form onSubmit={onCapturar} className="grid max-w-md grid-cols-1 gap-4">
          <CardTitle>Capturar ofrenda</CardTitle>
          <SelectField
            label="Tipo"
            value={tipoActual ? String(tipoActual.id) : ''}
            onChange={(e) => setElegido(e.target.value)}
            options={disponibles.map((t) => ({ value: String(t.id), label: t.nombre }))}
          />
          {tipoActual && tipoActual.nombre !== 'Ofrenda regular' ? (
            <Field
              label={tipoActual.nombre === 'Ofrenda especial' ? 'Concepto' : 'Nota (opcional)'}
              hint="Ej. Retiro, despensas"
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              required={tipoActual.nombre === 'Ofrenda especial'}
            />
          ) : null}
          <Field label="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required />
          {capturar.error ? <Alert tone="destructive">{capturar.error.message}</Alert> : null}
          <Button type="submit" disabled={capturar.isPending}>
            Guardar ofrenda
          </Button>
          <CardDescription>El Líder, el Respaldo o el Secretario la contará y firmará con su PIN, en la sección Ofrendas.</CardDescription>
        </form>
      ) : null}
    </Card>
  )
}

interface CapturasDeHoy {
  reuniones: { reunion_id: number; grupo: string }[]
  sin_reunion: string[]
}

/** La ofrenda del día para quien la cuenta: el Tesorero no entra a la lista de asistencia. */
export function CapturaDeHoy() {
  const hoy = useQuery({
    queryKey: ['ofrendas', 'hoy'],
    queryFn: () => api<CapturasDeHoy>('/api/grupos/ofrendas/hoy/'),
  })
  const reuniones = hoy.data?.reuniones ?? []
  const sinReunion = hoy.data?.sin_reunion ?? []
  return (
    <>
      {reuniones.map((r) => (
        <OfrendasReunion key={r.reunion_id} reunionId={r.reunion_id} titulo={`Ofrenda de hoy · ${r.grupo}`} />
      ))}
      {sinReunion.length > 0 ? (
        <CardDescription>
          {sinReunion.join(', ')}: cuando se pase lista hoy, aquí podrás capturar la ofrenda.
        </CardDescription>
      ) : null}
    </>
  )
}
