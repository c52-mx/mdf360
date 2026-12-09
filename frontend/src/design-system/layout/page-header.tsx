import type { ReactNode } from 'react'
import { moduleBg, type ModuleKey } from './module'
import { cn } from '@/lib/cn'

interface PageHeaderProps {
  title: string
  description?: string
  module?: ModuleKey
  actions?: ReactNode
  /** Encabezado en tarjeta con tinte verde, para la página de un grupo. */
  destacado?: boolean
}

/** Encabezado estándar de cada pantalla: título, descripción, color del módulo y acciones. */
export function PageHeader({ title, description, module, actions, destacado }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-center justify-between gap-3',
        destacado && 'rounded-card bg-module-grupos-soft p-4',
      )}
    >
      <div className="flex items-center gap-3">
        {module ? <span aria-hidden className={cn('size-3 rounded-full', moduleBg[module])} /> : null}
        <div>
          <h1 className="text-2xl leading-tight">{title}</h1>
          {description ? <p className="text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  )
}
