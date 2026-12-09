import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/cn'
import { Field } from './field'

export interface AudienceOption {
  value: string
  /** «grupo» y «unidad» se agrupan; lo demás queda siempre a la vista. */
  tipo: string
  label: string
}

interface AudiencePickerProps {
  options: AudienceOption[]
  selected: string[]
  onToggle: (value: string) => void
}

const SECCIONES = [
  { tipo: 'grupo', titulo: 'Grupos de conexión' },
  { tipo: 'unidad', titulo: 'Ministerios' },
]

const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/@/g, '')
    .trim()

/** Dentro de su sección sobra el prefijo «Grupo de Conexión · ». */
const corta = (o: AudienceOption) => o.label.split(' · ').pop() ?? o.label

/**
 * A quién va dirigida una publicación: lo general a la vista, grupos y ministerios agrupados y un
 * buscador (admite escribir @) para no recorrer listas largas.
 */
export function AudiencePicker({ options, selected, onToggle }: AudiencePickerProps) {
  const [buscar, setBuscar] = useState('')
  const [abiertas, setAbiertas] = useState<string[]>([])
  const q = normalizar(buscar)
  const agrupables = options.filter((o) => SECCIONES.some((s) => s.tipo === o.tipo))

  const chip = (o: AudienceOption, texto: string) => {
    const activa = selected.includes(o.value)
    return (
      <button
        key={o.value}
        type="button"
        aria-pressed={activa}
        onClick={() => onToggle(o.value)}
        className={cn(
          'presionable flex min-h-11 items-center rounded-full border px-4 text-left text-sm font-semibold',
          activa
            ? 'border-primary bg-primary-soft text-primary'
            : 'border-border text-muted-foreground hover:bg-muted',
        )}
      >
        {texto}
      </button>
    )
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-semibold">Dirigida a</legend>
      <div className="flex flex-wrap gap-2">
        {options.filter((o) => !agrupables.includes(o)).map((o) => chip(o, o.label))}
      </div>
      {agrupables.length > 3 ? (
        <Field
          label="Buscar grupo o ministerio"
          placeholder="@nombre"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          // Enter no debe publicar mientras se está buscando
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
        />
      ) : null}
      {SECCIONES.map(({ tipo, titulo }) => {
        const todas = agrupables.filter((o) => o.tipo === tipo)
        if (todas.length === 0) return null
        const abierta = abiertas.includes(tipo)
        const elegidas = todas.filter((o) => selected.includes(o.value))
        // Cerrada solo enseña lo elegido; buscando, lo que coincide
        const visibles = q
          ? todas.filter((o) => normalizar(o.label).includes(q))
          : abierta
            ? todas
            : elegidas
        if (q && visibles.length === 0) return null
        return (
          <div key={tipo} className="flex flex-col gap-2">
            <button
              type="button"
              aria-expanded={abierta || !!q}
              onClick={() =>
                setAbiertas((a) => (abierta ? a.filter((t) => t !== tipo) : [...a, tipo]))
              }
              className="presionable flex min-h-11 items-center justify-between gap-2 border-t border-border text-left font-semibold"
            >
              <span>
                {titulo} ({todas.length})
                {elegidas.length > 0 ? (
                  <span className="text-primary"> · {elegidas.length} elegidos</span>
                ) : null}
              </span>
              <ChevronDown
                aria-hidden
                className={cn('size-5 shrink-0', (abierta || q) && 'rotate-180')}
              />
            </button>
            {visibles.length > 0 ? (
              <div className="flex flex-wrap gap-2">{visibles.map((o) => chip(o, corta(o)))}</div>
            ) : null}
          </div>
        )
      })}
    </fieldset>
  )
}
