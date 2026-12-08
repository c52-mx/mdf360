export class ApiError extends Error {
  status: number
  code?: string
  data: Record<string, unknown>
  constructor(message: string, status: number, code?: string, data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.data = data
  }
}

const CAMPOS: Record<string, string> = { credential: 'PIN', monto_contado: 'Cantidad contada' }

/** El servidor responde con `detail` o, si falla la validación, con los mensajes de cada campo. */
function mensajeDeError(data: Record<string, unknown>, status: number, porOmision: string): string {
  if (typeof data.detail === 'string') return data.detail
  if (status !== 400) return porOmision
  const mensajes = Object.entries(data).flatMap(([campo, valor]) => {
    const textos = [valor].flat().filter((v): v is string => typeof v === 'string')
    if (campo === 'code' || textos.length === 0) return []
    if (campo === 'non_field_errors') return textos
    const nombre = CAMPOS[campo] ?? campo.charAt(0).toUpperCase() + campo.slice(1).replaceAll('_', ' ')
    return [`${nombre}: ${textos.join(' ')}`]
  })
  return mensajes.length > 0 ? mensajes.join(' ') : porOmision
}

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.split('=')[1]) : null
}

async function csrfToken(): Promise<string> {
  const existing = readCookie('csrftoken')
  if (existing) return existing
  const res = await fetch('/api/auth/csrf/', { credentials: 'same-origin' })
  return ((await res.json()) as { csrfToken: string }).csrfToken
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
}

/** Cliente de la API. Envía la cookie de sesión y el token CSRF en las peticiones que modifican datos. */
export async function api<T>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json'
    headers['X-CSRFToken'] = await csrfToken()
  }
  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  if (res.status === 204) return undefined as T
  const data = (await res.json().catch(() => ({}))) as { detail?: string; code?: string }
  if (!res.ok) {
    throw new ApiError(
      mensajeDeError(data as Record<string, unknown>, res.status, 'Ocurrió un error. Intenta de nuevo.'),
      res.status,
      data.code,
      data as Record<string, unknown>,
    )
  }
  return data as T
}

/** Envía un archivo (multipart). El navegador define el Content-Type con su separador. */
export async function apiUpload<T>(path: string, field: string, file: File): Promise<T> {
  const form = new FormData()
  form.append(field, file)
  const res = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'X-CSRFToken': await csrfToken() },
    body: form,
    credentials: 'same-origin',
  })
  const data = (await res.json().catch(() => ({}))) as { detail?: string; code?: string }
  if (!res.ok) {
    throw new ApiError(
      mensajeDeError(data as Record<string, unknown>, res.status, 'No se pudo subir el archivo.'),
      res.status,
      data.code,
      data as Record<string, unknown>,
    )
  }
  return data as T
}

/** Envía un formulario con varios archivos (multipart). */
export async function apiForm<T>(path: string, form: FormData): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'X-CSRFToken': await csrfToken() },
    body: form,
    credentials: 'same-origin',
  })
  const data = (await res.json().catch(() => ({}))) as { detail?: string; code?: string }
  if (!res.ok) {
    throw new ApiError(
      mensajeDeError(data as Record<string, unknown>, res.status, 'No se pudo guardar.'),
      res.status,
      data.code,
      data as Record<string, unknown>,
    )
  }
  return data as T
}
