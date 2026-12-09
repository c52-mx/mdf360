import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MuroFeed } from './muro-feed'
import type { Publicacion } from './types'

const publicacion: Publicacion = {
  id: 7,
  autor: 'Pastor',
  texto: 'Cena navideña para servidores',
  creada_en: '2026-11-09T20:00:00Z',
  audiencias: [{ tipo: 'segmento', id: 1, etiqueta: 'Servidores' }],
  es_mia: false,
  reacciones: { amen: 2 },
  mi_reaccion: null,
  comentarios_total: 1,
  fotos: [],
  fijada: false,
  editada: false,
  puede_editar: false,
  puede_quitar: false,
  puede_moderar: false,
  reportes: 0,
  yo_reporte: false,
}

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }))

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MuroFeed />
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

const destinosVacios = (url: string) => (url === '/api/muro/destinos/' ? json(200, []) : null)

describe('MuroFeed', () => {
  it('muestra las publicaciones con su audiencia y cuántas reacciones tienen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/')
          return json(200, { fijadas: [], resultados: [publicacion], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    expect(await screen.findByText('Cena navideña para servidores')).toBeTruthy()
    expect(screen.getByText('Servidores')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Amén, 2' })).toBeTruthy()
    expect(screen.getByText('1 comentario')).toBeTruthy()
  })

  it('en la vista previa no ofrece publicar, fijar ni eliminar', async () => {
    const llamadas: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        llamadas.push(url)
        const suya = { ...publicacion, puede_editar: true, puede_quitar: true, puede_moderar: true }
        return destinosVacios(url) ?? json(200, { fijadas: [], resultados: [suya], siguiente: null })
      }),
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MuroFeed audiencia={{ tipo: 'unidad', id: 2 }} vistaPrevia />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Cena navideña para servidores')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Fijar|Eliminar|Editar|Publicar|Compartir algo/ })).toBeNull()
    expect(llamadas).not.toContain('/api/muro/destinos/') // el compositor ni se monta
  })

  it('invita a esperar cuando todavía no hay nada', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (url: string) =>
          destinosVacios(url) ?? json(200, { fijadas: [], resultados: [], siguiente: null }),
      ),
    )
    montar()
    expect(await screen.findByText(/Aún no hay publicaciones para ti/)).toBeTruthy()
  })

  it('reacciona y refleja el cambio sin recargar el muro', async () => {
    const put = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/')
          return json(200, { fijadas: [], resultados: [publicacion], siguiente: null })
        if (url === '/api/muro/7/reaccion/' && init?.method === 'PUT') {
          put(init.body)
          return json(200, {
            ...publicacion,
            reacciones: { amen: 3 },
            mi_reaccion: 'amen',
          })
        }
        return json(404, {})
      }),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Amén, 2' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Amén, 3' })).toBeTruthy())
    expect(put).toHaveBeenCalledWith(JSON.stringify({ tipo: 'amen' }))
    expect(screen.getByRole('button', { name: 'Amén, 3' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('abre los comentarios y publica uno', async () => {
    const post = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/')
          return json(200, { fijadas: [], resultados: [publicacion], siguiente: null })
        if (url === '/api/muro/7/comentarios/' && init?.method === 'POST') {
          post(init.body)
          return json(201, {})
        }
        if (url === '/api/muro/7/comentarios/')
          return json(200, [
            {
              id: 1,
              autor: 'Ana',
              texto: 'Ahí estaré',
              creado_en: '2026-11-09T21:00:00Z',
              es_mio: false,
              puede_quitar: false,
            },
          ])
        return json(404, {})
      }),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: '1 comentario' }))
    expect(await screen.findByText('Ahí estaré')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Escribe un comentario'), {
      target: { value: 'Yo también' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Comentar' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith(JSON.stringify({ texto: 'Yo también' })))
  })

  it('quien puede publicar elige las audiencias y publica', async () => {
    const post = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/')
          return json(200, [
            { tipo: 'iglesia', id: 1, etiqueta: 'Toda la iglesia' },
            { tipo: 'segmento', id: 1, etiqueta: 'Servidores' },
          ])
        if (url === '/api/muro/' && init?.method === 'POST') {
          post(init.body)
          return json(201, publicacion)
        }
        if (url === '/api/muro/') return json(200, { fijadas: [], resultados: [], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir algo' }))
    const boton = await screen.findByRole('button', { name: 'Publicar' })
    fireEvent.change(screen.getByLabelText('¿Qué quieres compartir?'), {
      target: { value: 'Cena navideña' },
    })
    // sin audiencia no se puede publicar
    expect((boton as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Servidores' }))
    fireEvent.click(screen.getByRole('button', { name: 'Toda la iglesia' }))
    fireEvent.click(boton)
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        JSON.stringify({
          texto: 'Cena navideña',
          destinos: [
            { tipo: 'iglesia', id: 1 },
            { tipo: 'segmento', id: 1 },
          ],
        }),
      ),
    )
    // ya publicado, el formulario se vuelve a cerrar
    expect(await screen.findByRole('button', { name: 'Compartir algo' })).toBeTruthy()
  })

  it('quien no puede publicar no ve el compositor y puede reportar lo ajeno', async () => {
    const reporte = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/7/reportar/' && init?.method === 'POST') {
          reporte(init.body)
          return json(204, null)
        }
        if (url === '/api/muro/')
          return json(200, { fijadas: [], resultados: [publicacion], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    await screen.findByText('Cena navideña para servidores')
    expect(screen.queryByRole('button', { name: 'Compartir algo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reportar' }))
    fireEvent.change(screen.getByLabelText('¿Por qué la reportas? (opcional)'), {
      target: { value: 'Es spam' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    await waitFor(() => expect(reporte).toHaveBeenCalledWith(JSON.stringify({ motivo: 'Es spam' })))
  })

  it('quien modera ve fijadas arriba, los reportes y puede fijar', async () => {
    const fijar = vi.fn()
    const mia = {
      ...publicacion,
      id: 8,
      texto: 'Aviso fijo',
      fijada: true,
      puede_moderar: true,
      puede_quitar: true,
      reportes: 2,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/8/' && init?.method === 'PATCH') {
          fijar(init.body)
          return json(200, mia)
        }
        if (url === '/api/muro/')
          return json(200, { fijadas: [mia], resultados: [publicacion], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    const textos = (await screen.findAllByText(/Aviso fijo|Cena navideña para servidores/)).map(
      (e) => e.textContent,
    )
    expect(textos).toEqual(['Aviso fijo', 'Cena navideña para servidores'])
    expect(screen.getByText('Fijada')).toBeTruthy()
    expect(screen.getByText('2 personas la reportaron.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar fijado' }))
    await waitFor(() => expect(fijar).toHaveBeenCalledWith(JSON.stringify({ fijada: false })))
  })
  it('muestra las fotos de la publicación y permite quitarlas a quien puede', async () => {
    const quitada = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/') return json(200, [])
        if (url === '/api/muro/fotos/31/' && init?.method === 'DELETE') {
          quitada()
          return Promise.resolve(new Response(null, { status: 204 }))
        }
        if (url === '/api/muro/')
          return json(200, {
            fijadas: [],
            resultados: [{ ...publicacion, fotos: [31, 32], puede_quitar: true }],
            siguiente: null,
          })
        return json(404, {})
      }),
    )
    montar()
    const fotos = await screen.findAllByRole('img')
    expect(fotos.map((f) => f.getAttribute('src'))).toEqual([
      '/api/muro/fotos/31/',
      '/api/muro/fotos/32/',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 1' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, quitar' }))
    await waitFor(() => expect(quitada).toHaveBeenCalled())
  })

  it('con fotos exige confirmar el permiso de imagen y las sube a la publicación', async () => {
    const subidas: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/')
          return json(200, [{ tipo: 'iglesia', id: 1, etiqueta: 'Toda la iglesia' }])
        if (url === '/api/muro/' && init?.method === 'POST') return json(201, publicacion)
        if (url === '/api/muro/7/fotos/' && init?.method === 'POST') {
          const form = init.body as FormData
          subidas.push(`${(form.get('foto') as File).name}:${form.get('permiso_confirmado')}`)
          return json(201, publicacion)
        }
        if (url === '/api/muro/') return json(200, { fijadas: [], resultados: [], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir algo' }))
    const boton = (await screen.findByRole('button', { name: 'Publicar' })) as HTMLButtonElement
    fireEvent.change(screen.getByLabelText('¿Qué quieres compartir?'), {
      target: { value: 'Convivio' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Toda la iglesia' }))
    expect(boton.disabled).toBe(false)
    const archivo = new File(['x'], 'convivio.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Agregar fotos'), { target: { files: [archivo] } })
    expect(screen.getByText('convivio.jpg')).toBeTruthy()
    // con fotos, sin confirmar el permiso no se publica
    expect(boton.disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/Confirmo que las personas que aparecen/))
    expect(boton.disabled).toBe(false)
    fireEvent.click(boton)
    await waitFor(() => expect(subidas).toEqual(['convivio.jpg:true']))
  })

  it('si falla una foto avisa y limpia el formulario para no publicar dos veces', async () => {
    let creadas = 0
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/')
          return json(200, [{ tipo: 'iglesia', id: 1, etiqueta: 'Toda la iglesia' }])
        if (url === '/api/muro/' && init?.method === 'POST') {
          creadas += 1
          return json(201, publicacion)
        }
        if (url === '/api/muro/7/fotos/') return json(400, { detail: 'La imagen no es válida.' })
        if (url === '/api/muro/') return json(200, { fijadas: [], resultados: [], siguiente: null })
        return json(404, {})
      }),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir algo' }))
    const texto = await screen.findByLabelText('¿Qué quieres compartir?')
    fireEvent.change(texto, { target: { value: 'Con foto' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toda la iglesia' }))
    fireEvent.change(screen.getByLabelText('Agregar fotos'), {
      target: { files: [new File(['x'], 'mala.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(screen.getByLabelText(/Confirmo que las personas/))
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText(/ya se publicó, pero faltaron fotos/)).toBeTruthy()
    expect((texto as HTMLTextAreaElement).value).toBe('')
    expect(screen.queryByText('mala.jpg')).toBeNull()
    expect((screen.getByRole('button', { name: 'Publicar' }) as HTMLButtonElement).disabled).toBe(true)
    expect(creadas).toBe(1)
  })

  it('suma las fotos que se agregan una por una', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/muro/destinos/'
          ? json(200, [{ tipo: 'iglesia', id: 1, etiqueta: 'Toda la iglesia' }])
          : json(200, { fijadas: [], resultados: [], siguiente: null }),
      ),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir algo' }))
    const campo = (await screen.findByLabelText('Agregar fotos')) as HTMLInputElement
    // Como en el navegador: `files` es una lista viva que se vacía al limpiar el campo
    const lista: File[] = []
    Object.defineProperty(campo, 'files', { configurable: true, get: () => lista })
    Object.defineProperty(campo, 'value', {
      configurable: true,
      get: () => '',
      set: () => {
        lista.length = 0
      },
    })
    for (const nombre of ['una.jpg', 'dos.jpg', 'tres.jpg']) {
      lista.push(new File(['x'], nombre, { type: 'image/jpeg' }))
      fireEvent.change(campo)
    }
    for (const nombre of ['una.jpg', 'dos.jpg', 'tres.jpg']) {
      expect(screen.getByText(nombre)).toBeTruthy()
    }
  })

  it('en la página de un ministerio pide solo lo de ese lugar y publica directo ahí', async () => {
    const urls: string[] = []
    const post = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        urls.push(url)
        if (url.includes('/csrf/')) return json(200, { csrfToken: 'x' })
        if (url === '/api/muro/destinos/')
          return json(200, [
            { tipo: 'iglesia', id: 1, etiqueta: 'Toda la iglesia' },
            { tipo: 'unidad', id: 4, etiqueta: 'Cafetería' },
          ])
        if (url === '/api/muro/' && init?.method === 'POST') {
          post(init.body)
          return json(201, publicacion)
        }
        if (url.startsWith('/api/muro/?'))
          return json(200, { fijadas: [], resultados: [], siguiente: null })
        return json(404, {})
      }),
    )
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MuroFeed audiencia={{ tipo: 'unidad', id: 4 }} />
      </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir algo' }))
    expect(await screen.findByText('Se publicará en Cafetería.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Toda la iglesia' })).toBeNull()
    expect(urls).toContain('/api/muro/?audiencia_tipo=unidad&audiencia_id=4')
    fireEvent.change(screen.getByLabelText('¿Qué quieres compartir?'), {
      target: { value: 'Turno del domingo' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        JSON.stringify({ texto: 'Turno del domingo', destinos: [{ tipo: 'unidad', id: 4 }] }),
      ),
    )
  })
})
