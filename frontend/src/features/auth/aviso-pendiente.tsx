import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Alert, Button } from '@/design-system'
import { api } from '@/lib/api'

interface PerfilAviso {
  aviso_pendiente: boolean
}

/**
 * Quien no ha aceptado el aviso de privacidad vigente lo lee y lo acepta antes de seguir.
 * Mientras no se sepa (cargando o sin conexión) la aplicación se usa con normalidad.
 */
export function AvisoPendiente({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const perfil = useQuery({
    queryKey: ['mi-perfil'],
    queryFn: () => api<PerfilAviso>('/api/personas/mi-perfil/'),
    staleTime: 60_000,
  })
  const aviso = useQuery({
    queryKey: ['aviso-privacidad'],
    enabled: perfil.data?.aviso_pendiente === true,
    queryFn: () => api<{ version: string; texto: string }>('/api/personas/aviso-privacidad/'),
  })
  const aceptar = useMutation({
    mutationFn: () => api('/api/personas/mi-perfil/aceptar-aviso/', { method: 'POST', body: {} }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['mi-perfil'] }),
  })

  if (!perfil.data?.aviso_pendiente) return <>{children}</>
  if (aviso.isError) return <Alert tone="destructive">{aviso.error.message}</Alert>
  if (!aviso.data) return <p className="text-muted-foreground">Cargando…</p>
  return (
    <Alert tone="warning">
      <div className="flex flex-col gap-3">
        <h1 className="text-xl">Aviso de privacidad</h1>
        <span className="font-bold">Para continuar, léelo y acéptalo.</span>
        <p className="whitespace-pre-line">{aviso.data.texto}</p>
        <span className="text-sm">Versión {aviso.data.version}</span>
        {aceptar.error ? <span>{aceptar.error.message}</span> : null}
        <div>
          <Button onClick={() => aceptar.mutate()} disabled={aceptar.isPending}>
            Acepto el aviso de privacidad
          </Button>
        </div>
      </div>
    </Alert>
  )
}
