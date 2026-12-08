import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const responde = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))))

afterEach(() => vi.unstubAllGlobals())

describe('mensajes de error de la API', () => {
  it('usa el detalle cuando viene', async () => {
    responde(400, { code: 'invalid', detail: 'La corrección exige un motivo.' })
    await expect(api('/x')).rejects.toThrow('La corrección exige un motivo.')
  })

  it('dice qué campo está mal cuando el servidor valida campo por campo', async () => {
    responde(400, { monto: ['Se requiere un número válido.'], credential: ['Este campo es requerido.'] })
    await expect(api('/x')).rejects.toThrow(
      'Monto: Se requiere un número válido. PIN: Este campo es requerido.',
    )
  })

  it('conserva el mensaje general si no hay nada que explicar', async () => {
    responde(500, { error: 'traza interna' })
    await expect(api('/x')).rejects.toThrow('Ocurrió un error. Intenta de nuevo.')
  })
})
