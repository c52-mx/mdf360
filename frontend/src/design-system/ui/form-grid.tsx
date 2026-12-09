import type { FormHTMLAttributes, HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/**
 * Columnas que se reparten todo el ancho: una en el celular o en una ventana, dos o más en
 * pantallas amplias. Títulos, avisos, textos largos, grupos de casillas y botones ocupan el renglón.
 */
const rejilla = cn(
  'grid grid-cols-1 items-start gap-4 md:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]',
  '[&>h2]:col-span-full [&>p]:col-span-full [&>fieldset]:col-span-full',
  '[&>[role=alert]]:col-span-full [&>[role=status]]:col-span-full',
  '[&>div:has(textarea)]:col-span-full [&>div:not([class])]:col-span-full',
  '[&>button]:col-span-full md:[&>button]:min-w-64 md:[&>button]:justify-self-start',
)

export function FormGrid({ className, ...props }: FormHTMLAttributes<HTMLFormElement>) {
  return <form className={cn(rejilla, className)} {...props} />
}

/** La misma distribución para un bloque de campos dentro de un formulario. */
export function FieldGrid({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn(rejilla, className)} {...props} />
}
