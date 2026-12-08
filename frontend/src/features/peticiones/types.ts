export type TipoCampo = 'texto' | 'textarea' | 'seleccion' | 'casilla'

export interface Campo {
  clave: string
  etiqueta: string
  tipo: TipoCampo
  requerido: boolean
  activo: boolean
  /** Si el campo identifica a la persona; se oculta cuando se pide ocultar el nombre. */
  identifica?: boolean
  opciones: string[]
}

export type Visibilidad = 'lideres' | 'grupo' | 'equipo'

export const visibilidadOpciones: { value: Visibilidad; label: string; ayuda: string }[] = [
  { value: 'lideres', label: 'Solo líderes', ayuda: 'La ven el Líder, el Supervisor y la dirección.' },
  {
    value: 'equipo',
    label: 'Equipo de oración',
    ayuda: 'La ven también quienes forman el equipo de oración de la iglesia.',
  },
]

/** Quién podrá leer la petición según su alcance (para la leyenda de privacidad al capturar). */
export const quienLee: Record<Visibilidad, string> = {
  lideres: 'el Líder, el Supervisor y la dirección de la iglesia',
  // «Mi grupo» ya no se ofrece: un integrante común solo ve las peticiones que él mismo registró
  grupo: 'el Líder, el Supervisor y la dirección de la iglesia',
  equipo: 'el equipo de oración de la iglesia, el Líder, el Supervisor y la dirección',
}

/** Las peticiones personales no pasan por un grupo: las lee solo la dirección (y el equipo). */
export const ayudaPersonal: Record<Visibilidad, string> = {
  lideres: 'La ve la dirección de la iglesia (Pastor y Ancianos).',
  grupo: 'La ve la dirección de la iglesia (Pastor y Ancianos).',
  equipo: 'La ven también quienes forman el equipo de oración de la iglesia.',
}

export const quienLeePersonal: Record<Visibilidad, string> = {
  lideres: 'la dirección de la iglesia (Pastor y Ancianos)',
  grupo: 'la dirección de la iglesia (Pastor y Ancianos)',
  equipo: 'el equipo de oración y la dirección de la iglesia',
}

export interface Formulario {
  version: number
  campos: Campo[]
  visibilidad_por_defecto?: Visibilidad
  dias_retencion?: number
}

export interface Origen {
  tipo: string
  tipo_display: string
  id: number
  etiqueta: string
  referencia_id: number | null
}

export type Valores = Record<string, string | boolean>

export interface Peticion {
  id: number
  origen: Origen
  estado: 'activa' | 'atendida'
  estado_display: string
  visibilidad: Visibilidad
  visibilidad_display: string
  ocultar_nombre: boolean
  puede_gestionar?: boolean
  creada_en: string
  expira_en: string
  datos?: Valores
  formulario_version?: number
  ilegible?: boolean
}

export interface Pagina<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export const tipoCampoLabel: Record<TipoCampo, string> = {
  texto: 'Texto corto',
  textarea: 'Texto largo',
  seleccion: 'Lista de opciones',
  casilla: 'Casilla (sí/no)',
}
