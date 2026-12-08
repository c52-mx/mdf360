import { Button, Card, CardDescription, CardTitle } from '@/design-system'
import type { Estudio } from './types'

/** El estudio de la semana: título, audio y los PDF. */
export function EstudioCard({ estudio: e }: { estudio: Estudio | null }) {
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Estudio de la semana</CardTitle>
      {e ? (
        <>
          <p className="font-bold">{e.titulo}</p>
          {e.audio ? (
            <audio controls preload="none" src={e.audio} className="w-full">
              Tu navegador no puede reproducir el audio.
            </audio>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {e.pdf_adultos ? (
              <Button asChild variant="outline">
                <a href={e.pdf_adultos} target="_blank" rel="noreferrer">
                  PDF adultos
                </a>
              </Button>
            ) : null}
            {e.pdf_ninos ? (
              <Button asChild variant="outline">
                <a href={e.pdf_ninos} target="_blank" rel="noreferrer">
                  PDF niños
                </a>
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <CardDescription>Todavía no se ha publicado el estudio de esta semana.</CardDescription>
      )}
    </Card>
  )
}
