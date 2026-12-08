import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisoPendiente } from './aviso-pendiente'

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }))

function montar(pendiente: boolean, llamadas: string[] = []) {
  let falta = pendiente
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
      if (init?.method === 'POST') {
        llamadas.push(url)
        falta = false
        return json(200, { aviso_pendiente: false })
      }
      if (url.includes('/aviso-privacidad/')) return json(200, { version: '1.0', texto: 'Texto oficial' })
      return json(200, { aviso_pendiente: falta })
    }),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AvisoPendiente>
        <p>Contenido de la pantalla</p>
      </AvisoPendiente>
    </QueryClientProvider>,
  )
  return llamadas
}

afterEach(() => vi.unstubAllGlobals())

describe('AvisoPendiente', () => {
  it('no deja pasar hasta aceptar el aviso, y al aceptarlo lo registra y abre la pantalla', async () => {
    const llamadas = montar(true)
    expect(await screen.findByText('Texto oficial')).toBeInTheDocument()
    expect(screen.queryByText('Contenido de la pantalla')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Acepto el aviso de privacidad' }))
    expect(await screen.findByText('Contenido de la pantalla')).toBeInTheDocument()
    expect(llamadas).toContain('/api/personas/mi-perfil/aceptar-aviso/')
  })

  it('no aparece si la persona ya aceptó la versión vigente', async () => {
    montar(false)
    expect(await screen.findByText('Contenido de la pantalla')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Acepto el aviso de privacidad' })).toBeNull()
  })
})
