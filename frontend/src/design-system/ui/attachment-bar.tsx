import { Images } from 'lucide-react'

/** Barra «Añadir a tu publicación», como la de las redes sociales que la gente ya conoce. */
export function AttachmentBar({ onFiles }: { onFiles: (files: File[]) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-control border border-border py-1 pl-4 pr-1">
      <span className="font-semibold">Añadir a tu publicación</span>
      <label className="presionable flex h-11 cursor-pointer items-center gap-2 rounded-control px-3 font-semibold text-success hover:bg-success-soft has-focus-visible:outline-3 has-focus-visible:outline-ring">
        <Images aria-hidden className="size-6" />
        Foto
        <input
          type="file"
          accept="image/*"
          multiple
          aria-label="Agregar fotos"
          className="sr-only"
          onChange={(e) => {
            // Copiar antes de limpiar: React puede aplicar el cambio de estado después
            const nuevas = Array.from(e.target.files ?? [])
            e.target.value = ''
            onFiles(nuevas)
          }}
        />
      </label>
    </div>
  )
}
