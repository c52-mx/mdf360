import { Pin } from 'lucide-react'
import type { ReactNode } from 'react'
import { Avatar } from './avatar'

/** Franja superior de lo fijado: color, icono y palabra, para no depender solo del color. */
export function PinnedStrip() {
  return (
    <div className="flex items-center gap-2 bg-accent-soft px-4 py-2 text-sm font-bold">
      <Pin aria-hidden className="size-4" />
      Fijada
    </div>
  )
}

/** Quién publica y cuándo, con sus iniciales (sin fotos de perfil de otras personas). */
export function PostHeader({ name, meta }: { name: string; meta: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden>
        <Avatar name={name} />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="font-bold">{name}</span>
        <span className="text-sm text-muted-foreground">{meta}</span>
      </div>
    </div>
  )
}
