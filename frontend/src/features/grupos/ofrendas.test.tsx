import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvalForm, CapturaDeHoy, type Ofrenda } from './ofrendas'

const ofrenda: Ofrenda = {
  id: 9,
  reunion_id: 1,
  fecha: '2026-10-22',
  grupo: 'Conexión Norte',
  tipo: 'regular',
  tipo_display: 'Ofrenda regular',
  concepto: '',
  monto: '1250.00',
  estado: 'pendiente',
  estado_display: 'Pendiente de aval',
  con_diferencia: false,
}

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }))

afterEach(() => vi.unstubAllGlobals())

function montar(onListo = () => {}, extra: Partial<Ofrenda> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AvalForm ofrenda={{ ...ofrenda, ...extra }} onListo={onListo} />
    </QueryClientProvider>,
  )
}

describe('AvalForm', () => {
  it('avisa si la cifra coincide o si hay diferencia antes de avalar', () => {
    montar()
    const campo = screen.getByLabelText('Cantidad que contaste')
    fireEvent.change(campo, { target: { value: '1250' } })
    expect(screen.getByText('La cifra coincide con la capturada.')).toBeInTheDocument()
    fireEvent.change(campo, { target: { value: '1200' } })
    expect(screen.getByText(/Faltan \$50\.00/)).toBeInTheDocument()
  })

  it('en la segunda firma del grupo no deja firmar si su conteo no coincide', () => {
    montar(() => {}, { accion: 'firmar' })
    fireEvent.change(screen.getByLabelText('Cantidad que contaste'), { target: { value: '1200' } })
    expect(screen.getByText(/que se corrija la captura antes de firmar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Firmar conteo' })).toBeDisabled()
  })

  it('al recibir manda el recuento con su observación a la ruta de recepción', async () => {
    const llamadas: { url: string; body: Record<string, string> }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        llamadas.push({ url, body: JSON.parse(String(init?.body)) })
        return json(200, ofrenda)
      }),
    )
    const listo = vi.fn()
    montar(listo, { accion: 'recibir', estado: 'firmada' })
    fireEvent.change(screen.getByLabelText('Cantidad que contaste'), { target: { value: '1200' } })
    expect(screen.getByText(/En finanzas quedará tu cifra/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Observación (opcional)'), { target: { value: 'Billete roto' } })
    fireEvent.change(screen.getByLabelText('Escribe tu PIN para confirmar'), { target: { value: '482915' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción' }))
    await waitFor(() => expect(listo).toHaveBeenCalled())
    expect(llamadas[0].url).toBe('/api/grupos/ofrendas/9/recepcion/')
    expect(llamadas[0].body.observacion).toBe('Billete roto')
  })

  it('envía la cifra y el PIN, y avisa al terminar', async () => {
    const aval = vi.fn(() => json(200, ofrenda))
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (init?.method === 'POST') return aval()
        return json(404, {})
      }),
    )
    const listo = vi.fn()
    montar(listo)
    fireEvent.change(screen.getByLabelText('Cantidad que contaste'), { target: { value: '1250' } })
    fireEvent.change(screen.getByLabelText('Escribe tu PIN para confirmar'), { target: { value: '482915' } })
    fireEvent.click(screen.getByRole('button', { name: 'Avalar cifra' }))
    await waitFor(() => expect(listo).toHaveBeenCalled())
    expect(aval).toHaveBeenCalledTimes(1)
  })

  it('muestra el error si el PIN es incorrecto', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (init?.method === 'POST') return json(400, { code: 'invalid_pin', detail: 'El PIN no es correcto.' })
        return json(404, {})
      }),
    )
    montar()
    fireEvent.change(screen.getByLabelText('Cantidad que contaste'), { target: { value: '1250' } })
    fireEvent.change(screen.getByLabelText('Escribe tu PIN para confirmar'), { target: { value: '000001' } })
    fireEvent.click(screen.getByRole('button', { name: 'Avalar cifra' }))
    expect(await screen.findByText('El PIN no es correcto.')).toBeInTheDocument()
  })
})

describe('CapturaDeHoy', () => {
  it('ofrece capturar la ofrenda de la reunión de hoy y avisa de la que falta abrir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/ofrendas/hoy/'))
          return json(200, { reuniones: [{ reunion_id: 2, grupo: 'Norte' }], sin_reunion: ['Sur'] })
        if (url.includes('/tipos/')) return json(200, { puede_administrar: false, tipos: [] })
        return json(200, { ofrendas: [], puede_capturar: true, puede_avalar: true })
      }),
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CapturaDeHoy />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Ofrenda de hoy · Norte')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar ofrenda' })).toBeInTheDocument()
    expect(screen.getByText(/Sur: cuando se pase lista hoy/)).toBeInTheDocument()
  })
})
