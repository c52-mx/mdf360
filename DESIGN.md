# DESIGN.md — MDF360

Sistema de diseño de MDF360, la plataforma de comunidad y discipulado de Mundo de Fe México.

La fuente de verdad del código es `frontend/src/styles/theme.css` y `frontend/src/design-system/`.

## 1. Idea visual

Una casa abierta, no un panel de control. Cálido, claro y sin prisa. Primero el celular.
La usan personas mayores: letra grande, botones grandes y una acción principal por bloque.

| Espacio | Qué debe sentirse | Patrón de referencia |
|---|---|---|
| Comunidad | Un muro familiar: la foto y la persona mandan | Airbnb: tarjetas con la foto primero |
| Grupos | Una reunión en casa: cercano y ordenado | Starbucks: fondo cálido, formas suaves, espacio en vez de líneas |
| Administración | Una libreta bien llevada: densa pero tranquila | Notion: tarjetas planas, líneas finas, tintes para categorías |

Las referencias aportan patrones. Colores, fuentes y marca son los de MDF360.

## 2. Color

### Marca (sin cambios)

| Token | Valor | Uso |
|---|---|---|
| `primary` | `#884088` | La única señal de «tócame»: botones, enlaces, pestaña activa |
| `primary-soft` | `#efe3ef` | Fondo de elementos seleccionados y etiquetas de audiencia |
| `accent` | `#f08020` | Solo destacar lo fijado o un evento. Nunca en botones |
| `accent-soft` | `#fdf0e3` | Franja de aviso fijado |

### Superficies (neutro cálido)

| Token | Antes | Ahora |
|---|---|---|
| `background` | `#f7f8fa` | `#faf6f0` |
| `card` | `#ffffff` | `#ffffff` |
| `muted` | `#ece8ed` | `#f1ebe3` |
| `border` | `#d9d4da` | `#e6ded3` |
| `foreground` | `#201e1f` | `#201e1f` |
| `muted-foreground` | `#5b5560` | `#5b5560` |

### Estados y módulos (sin cambios)

Éxito `#00793a`, aviso `#a04f00`, error `#b3261e`, cada uno con su tinte suave, icono y texto.
Módulos: grupos `#00a850`, cursos `#3090d0`, niños `#f08020`, administración `#884088`.
El color de módulo va en puntos, franjas y tintes; **nunca como texto ni como fondo de texto blanco**.

Las paletas de *Mi cuenta > Color* siguen cambiando solo `primary`, `primary-soft` y `ring`.

## 3. Tipografía

- Cuerpo: Nunito Sans. Títulos: Montserrat 500–600.
- Base: 18 px (`html { font-size: 112.5% }`). No se baja.

| Rol | Tamaño | Peso |
|---|---|---|
| Título de pantalla | 1.5rem | 600 |
| Título de tarjeta | 1.125rem | 600 |
| Cuerpo | 1rem | 400, interlineado 1.5 |
| Meta (fecha, audiencia) | 0.875rem | 400–600 |
| Barra inferior | 0.75rem | 500, siempre con icono |

## 4. Componentes

**Botón.** `h-12` (54 px con la base de 18 px); `lg` `h-14`, `sm` `h-11`. Radio `0.75rem`. Un solo botón relleno por bloque;
los demás son contorno o fantasma. Al tocar, `scale(0.97)`.

**Campo.** `h-12` (54 px), radio `0.75rem`, etiqueta siempre visible arriba.

**Tarjeta.** Blanca, borde de 1 px, radio `1rem`, sin sombra en reposo.

**Publicación (Comunidad).**
1. Avatar con iniciales, autor y fecha. Sin fotos de perfil de otras personas.
2. Foto a todo el ancho de la tarjeta, proporción 4:3, cuando la publicación la tiene.
3. Texto.
4. Audiencia como etiqueta `primary-soft`.
5. Barra de reacciones (Me gusta, Amén, Me encanta) y comentarios, 44 px de alto.

Al publicar, las fotos se agregan desde la barra «Añadir a tu publicación» y la audiencia se elige
con grupos y ministerios agrupados, con buscador. El formulario para publicar arranca cerrado en un botón de contorno, «Compartir algo», para que lo
primero que se vea sean las publicaciones.

Lo fijado lleva una franja superior `accent-soft` con icono y la palabra «Fijada».

**Grupo.** Encabezado con tinte verde suave, nombre, día y hora. La acción del día
(«Pasar lista de hoy») es el botón relleno. Las secciones largas van en acordeón.

**Tabla (Administración).** Encabezado `muted`, filas de 56 px separadas por línea fina, scroll
horizontal dentro de su caja, orden por columna. Cifras alineadas a la derecha.

## 5. Distribución

- Escala de espacio: 4, 8, 12, 16, 24, 32.
- Celular: una columna, margen de 16 px, separación de 16 px entre tarjetas.
- Escritorio: menú lateral claro de 16rem, con los tres espacios desplegables y la opción actual
  marcada con una barra a la izquierda. Contenido hasta 72rem. El muro no pasa de 42rem.
- Formularios: usan `FormGrid`, que reparte los campos en columnas según el ancho disponible.
- Barra inferior de máximo 5 opciones; el resto en «Más».
- Selector de espacio (Comunidad, Grupos, Administración) arriba, en pastillas de 44 px.

## 6. Profundidad y movimiento

Plano por defecto. Sombra solo en lo que flota (hoja «Más», modales, avisos).
Movimiento corto y con propósito; se respeta `prefers-reduced-motion`.

## 7. Sí y no

**Sí:** una acción principal por bloque; icono con texto; foto grande; aire entre secciones.

**No:** naranja en botones; texto de color de módulo; texto menor de 0.75rem; degradados;
sombras decorativas; estilos definidos en una pantalla (`npm run lint:styles` lo rechaza).

## 8. Accesibilidad y adaptación

Contraste mínimo AA. Toque mínimo 44 px. El color nunca va solo. Cada campo con su `label`.
Probar a 360 px de ancho y con el texto del sistema ampliado. No hay modo oscuro definido.

## 9. Guía para agentes

Antes de crear una pantalla: ubicarla en su espacio, componerla con `@/design-system` y diseñarla
para celular. Si falta un componente, agregarlo al sistema de diseño y a `/diseno`, no a la pantalla.

> Referencias: patrones inspirados en los análisis `airbnb`, `starbucks` y `notion` de
> [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (MIT).
