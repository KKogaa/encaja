# Design system: Loseta

How encaja looks. [Screens](design.md) says what each screen is for and always wins: this document changes the
look, not the content or the flow. Read both before an interface story.

**Status:** built. All the slices at the end are done.

## The idea

The cement-tile floor of an old Lima flat. Each home gets a tile, and that tile follows it from the shortlist to
the comparison. When a home has photos we may show, the first one takes the tile's place in the shortlist, the
chat, the alerts and the comparison, at the same size. Everything around the tiles is quiet: flat cards, one green, big prices.

The product is about a piece that fits. The start page shows it: a floor with one gap, and the tile that finds its
place there, beside the chat (above it on a phone). encaja's name in the chat carries one of its tiles.

## Colour

Use the token, never the hex value. Light and dark follow the device; there is no switch.

| Token         | Light     | Dark      | Use                                                      |
| ------------- | --------- | --------- | -------------------------------------------------------- |
| `background`  | `#e8eee7` | `#111b18` | The page                                                 |
| `card`        | `#fbfcf9` | `#1a2824` | Header, cards, fields, table                             |
| `foreground`  | `#15241f` | `#edf2ec` | Text                                                     |
| `muted`       | `#4c5d56` | `#a9bab2` | Hints, labels of a value, "no indicado", field borders   |
| `primary`     | `#17594a` | `#8fd0b8` | Main button, links, the chosen option, markers           |
| `on-primary`  | `#ffffff` | `#0d211b` | Text on `primary`                                        |
| `line`        | `#c3cfc5` | `#34463f` | Dividers, loading shapes, disabled button. Never text    |
| `wait`        | `#f7dc97` | `#5a4413` | "Por confirmar" and whatever needs the person            |
| `on-wait`     | `#4a3300` | `#ffe5a6` | Text on `wait`                                           |
| `danger`      | `#9d3522` | `#ff9c86` | "No cumple", what you give up, errors, the delete button |
| `on-danger`   | `#ffffff` | `#2b0f08` | Text on `danger`                                         |
| `danger-tint` | `#f6e3dc` | `#3a221c` | Background of an error message                           |
| `focus`       | `#b05c00` | `#f4c04d` | Focus ring only                                          |

Tile colours are the same in light and dark and appear only inside tiles: green `#17594a`, cream `#f3efe0`,
mustard `#e2a82e`, brick `#a8412c`, blue `#3b6787`, black `#1d2b27`.

### Contrast

Measured with the WCAG formula. Text needs 4.5, a border or ring that carries meaning needs 3. A new pair gets
measured before it is used.

| Pair                      | Light | Dark  |
| ------------------------- | ----- | ----- |
| foreground on background  | 13.66 | 15.51 |
| foreground on card        | 15.64 | 13.48 |
| muted on background       | 5.92  | 8.67  |
| muted on card             | 6.78  | 7.54  |
| primary on background     | 6.95  | 9.95  |
| primary on card           | 7.95  | 8.65  |
| on-primary on primary     | 8.19  | 9.50  |
| on-wait on wait           | 8.86  | 7.49  |
| danger on background      | 6.01  | 8.67  |
| danger on card            | 6.88  | 7.54  |
| on-danger on danger       | 7.08  | 8.81  |
| foreground on danger-tint | 12.99 | 12.99 |
| foreground on line        | 10.01 | 8.84  |
| focus on background       | 4.07  | 10.47 |
| focus on card             | 4.66  | 9.10  |
| on-primary on its hover   | 8.94  | 10.04 |
| on-danger on its hover    | 8.01  | 9.42  |
| primary on tinted card    | 7.02  | 7.28  |
| primary on background 8%  | 6.16  | 8.50  |
| primary on wait           | 6.10  | 8.65  |
| muted on wait             | 5.20  | 4.56  |

`line` on `card` is about 1.5, so it only separates. A field border uses `muted`.

## Type

Two free Google fonts, served by the app through `next/font/google`:

- **Gabarito** 700: the logo, headings, prices, the home's number and comparison column names.
- **Figtree** 400 to 700, normal and italic: everything else.

| Role                               | Phone     | Desktop   | Font     |
| ---------------------------------- | --------- | --------- | -------- |
| Page title (h1)                    | 36 / 1.05 | 48 / 1.05 | Gabarito |
| Monthly cost in the shortlist      | 28 / 1.05 | 38 / 1.05 | Gabarito |
| Monthly cost in the comparison     | 22 / 1.15 | 32 / 1.15 | Gabarito |
| Section title (h2)                 | 22 / 1.2  | 22 / 1.2  | Gabarito |
| District of a home (h2)            | 21 / 1.1  | 26 / 1.1  | Gabarito |
| Title inside a home (h3)           | 17 / 1.3  | 17 / 1.3  | Gabarito |
| Button                             | 17 bold   | 17 bold   | Figtree  |
| Text, fields                       | 16 / 1.45 | 16 / 1.45 | Figtree  |
| Hint, label of a value, footer     | 14 / 1.4  | 14 / 1.4  | Figtree  |
| Account links, facts inside a home | 15 / 1.45 | 15 / 1.45 | Figtree  |
| Column name, 2 or 3 homes          | 18 / 1.1  | 24 / 1.1  | Gabarito |
| Column name, 4 or 5 homes          | 13 / 1.1  | 20 / 1.1  | Gabarito |

Sizes are in px at the default text size; write them in `rem`. Titles use `-0.01em` letter spacing and
`text-wrap: balance`. Nothing is smaller than 14, except in a comparison of 4 or 5 homes on a phone. A field
is never below 16, or iPhones zoom in. An amount never breaks between "S/" and the number.

## Space and shape

- Between things: 4, 8, 10, 12, 16, 20, 24, 32, 40, 64. Inside a component, use the sizes given for it.
- Page: 20 at the sides on a phone, 32 on desktop. Content is at most 860 wide. Desktop starts at 800
  (`--breakpoint-md: 50rem`).
- 10 between cards on a phone, 12 on desktop. 16 inside a card, 22 on desktop.
- Corners: 12 for cards and the table, 8 for buttons, fields and notices. A chat bubble has one corner of 4,
  on the side of who speaks. Nothing is a pill.
- No shadows, gradients or blur, except the loose tile on the start page. A card differs from the page by its
  colour.
- Anything to tap is at least 44 tall. The one exception is the source link inside an opened home, at 31.

## Tokens in code

They go in `src/app/globals.css`. `background` and `foreground` keep their names, so screens that haven't
moved yet still work.

```css
:root {
  color-scheme: light dark;
  --page-background: light-dark(#e8eee7, #111b18);
  --page-foreground: light-dark(#15241f, #edf2ec);
  --page-card: light-dark(#fbfcf9, #1a2824);
  /* one line per token in the table */
}

@theme inline {
  --color-background: var(--page-background);
  --color-foreground: var(--page-foreground);
  --color-card: var(--page-card);
  --font-sans: var(--font-figtree);
  --font-display: var(--font-gabarito);
  --radius-control: 0.5rem;
  --radius-card: 0.75rem;
  --breakpoint-md: 50rem;
}
```

- `@theme inline` creates classes, not `--color-*` variables. Outside a class, use `var(--page-primary)`,
  never `var(--color-primary)`.
- Load the fonts with `variable: "--font-figtree"` and `variable: "--font-gabarito"`, and put both classes on
  `<html>`. On `<body>`, the text falls back to the system font.

## Tiles

A tile is decoration. It is `aria-hidden`, and the number and the district always say which home it is.

**Which tile.** Hash the listing's id: one part picks the motif (5), another the colourway (6). Nothing else
decides it, so a home has the same tile on every screen, and two homes on one screen may share a tile. A
listing saved only in the browser is identified by its position, so its tile can change after a delete. Both
are fine, because nothing depends on the tile.

**Drawing.** Each motif is an SVG of 100 by 100 with three colours: _a_ the ground, _b_ the figure, _c_ the
accent. Fill the ground with a rectangle from -0.4 to 100.4. Draw each quarter shape once and repeat it turned
0, 90, 180 and 270 degrees around the centre, with a 0.8 stroke of its own colour, or thin seams show.

| Motif   | Quarter shapes, in order                                                                                                           | Once, at the centre                                                                         |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Petal   | b `M50 50Q50 8 8 8Q8 50 50 50`, c `M50 0L62 12L50 24L38 12Z`                                                                       | c circle, radius 9                                                                          |
| Rings   | b `M0 0H50A50 50 0 0 1 0 50Z`, a `M0 0H36A36 36 0 0 1 0 36Z`, c `M0 0H22A22 22 0 0 1 0 22Z`                                        | c `M50 34L66 50L50 66L34 50Z`                                                               |
| Diamond | c `M0 0H18L0 18Z`, after the centre shapes                                                                                         | b `M50 0L100 50L50 100L0 50Z`, c `M50 22L78 50L50 78L22 50Z`, b `M50 36L64 50L50 64L36 50Z` |
| Star    | c `M0 0H30A30 30 0 0 1 0 30Z`, b `M50 50L38 26L50 4L62 26Z`, b at 72% opacity `M50 50L62 26L82 18L74 38Z`                          | none                                                                                        |
| Cross   | c `M0 0H34A34 34 0 0 1 0 34Z`, a `M0 0H20A20 20 0 0 1 0 20Z`, b `M50 0Q78 25 50 50Q22 25 50 0`, a `M50 14Q60 27 50 40Q40 27 50 14` | c circle, radius 7                                                                          |

Colourways (a, b, c), all checked with all five motifs:

1. green, cream, mustard
2. cream, blue, black
3. mustard, cream, green
4. brick, cream, mustard
5. blue, cream, mustard
6. black, cream, brick

**Size.** Two by two tiles for a home in the shortlist, four by two for a comparison column, with
`preserveAspectRatio="xMidYMid slice"`. Never one stretched tile.

**Photo.** It fills the tile's box, cropped to cover it, with the number on top, so a home with a photo and one
without line up. Until it arrives, the box is flat `line`. If it fails or takes more than 4 s, the home's tile shows
in the same box, and nothing moves or says so; a late photo still takes its place. A home without photos has its
tile and no message. Unlike a tile, a photo has a text for screen readers, which says only whose it is: "Foto del
aviso 1, Lince". Only photos near the screen load, at most 60 KB each.

**All the photos.** In the open details, a grid of squares right under the link, edge to edge, with 2 between them: 4
across on a phone, 6 on desktop, in the site's order. A single photo shows whole instead. A photo that fails leaves the
home's tile in its cell. They are asked for only once the details open. If the site asks for its name, one line under
them says "Fotos: <site>".

**Viewer.** Any photo opens it, full screen, and so does the photo in the tile: the district and "Cerrar" on top, the
photo whole, "Foto 3 de 12" between two outlined arrow buttons, and the grid below (on the right on desktop) with a
`primary` edge on the current one. It moves by swipe, arrow keys, Home and End, and closes with Esc, back to where it
was opened. An arrow at an end turns `line` and `muted`. With one photo there are no arrows and no grid. A photo that
fails says "No pudimos cargar esta foto." with "Reintentar", and its square stays flat. With reduced motion nothing
slides. A named site shows under the position, with the link to the advert. Each photo's text for screen readers
says its number and its home: "Foto 3 de 12 del aviso 1, Lince".

**Photos picked, not built.** The rest of the same look, for the story that adds it:

- **Comparison (#141):** the first photo in the box of the column's tile, at the same size.

**Logo.** One petal tile in colourway 1, 26 wide, next to "encaja" in Gabarito 24.

**Start page floor.** Petal tiles of 80: ground `#17594a`, figure `#cfdccb`, accent `#7fa892`, the same in light
and dark. Joints are lines along every tile edge, `#0d3b31` at 35%. From 800 wide (`md`) it fills the right half of the
page, full height under the header, with the chat in the left half; it stays in view while chatting, so sending
moves nothing sideways. On a phone it is a 160 band under the header that leaves when a conversation starts, to
give the thread its space. At the centre of the floor, so it is never cropped:

1. The gap: one tile's square, `#0b2b24`.
2. The tile that fills it: a petal tile in mustard, cream, brick. It starts lifted 13 right and 18 up, turned 9
   degrees, over a shadow of `#0b2b24` at 45%, turned with it. After 0.8 s it slides, turns and settles into the
   gap in 1.4 s while the shadow fades, once, and stays. With `prefers-reduced-motion` it does not move: it stays
   lifted over the gap.

The opening screen says it in words above the chat: "Encuentra el depa que encaja contigo." (20 on a phone, 30
from 800). It is a title, not a landing hero, and leaves the screen with the first message.

A home card takes its wide layout only where its own column has room (736), so in the
chat beside the floor it keeps the phone layout on most screens.

**Project stage.** A new project's home tile keeps its motif and colourway and shows how much is laid: every
cell ("Entrega inmediata", or no stage stated), the second and third of the four ("En construcción"), or none
("En planos"). A cell not yet laid is cream `#f3efe0` with the motif's lines in `#17594a`. The stage is also
written on the card.

Tiles appear on the start page, on homes and in the logo. Not as page backgrounds, dividers, icons or empty
states.

## Components

Shared ones live in `src/components/`. Today each screen repeats its own classes; a slice replaces them with
these.

### Header and footer

Header on `card` with a `line` below, at least 56 tall: logo on the left, account links on the right at 15,
without underline. With assistant access on, the first item is an outlined button to `/conectar`: on desktop a
Secondary button reading "Agregar a Claude o ChatGPT"; on a phone "Conectar IA", 44 tall, 15 bold, 12 at the sides.
Under 360 it leaves the row for a second one, right-aligned, with the full words, and phones drop "Salir" from the bar
for a text link beside the "Tu cuenta" title. Footer in `muted` 14, with the source link always visible.

### Buttons

| Kind      | Look                                               | Use                                       |
| --------- | -------------------------------------------------- | ----------------------------------------- |
| Primary   | `primary` fill, 52 tall, full width on a phone     | The one main action of the screen         |
| Secondary | 1.5 border and text in `primary`, no fill, 46 tall | An action inside a card, "Cancelar"       |
| Danger    | `danger` fill, 52 tall                             | Only the final step of deleting something |
| Text link | `primary`, weight 600, underlined 4 below          | Everything else, including "Ver detalles" |

- On desktop a primary button fits its text, with a minimum of 260.
- A link that looks like a button uses the same component as the button.
- A primary button may carry the price it charges ("Pagar S/ 9.90"). One line at 390, or shorten the label.
- Hover: a filled button mixes in 12% of `foreground`; a secondary one gets an 8% `primary` fill; a link's
  underline gets thicker.

### Fields

- Label above in bold. Field on `card` with a 1.5 `muted` border and 12 by 14 inside.
- The main text box of a form is 18 with at least 150 of height.
- A placeholder is an example, never the label. A hint goes below, in `muted` 14.
- Checkbox: the browser's own, 20 wide, in `primary` (`accent-color`), in a row at least 48 tall that is all
  tappable.
- Radio: the same as the checkbox.
- Yes or no: two secondary buttons side by side with `aria-pressed`. The chosen one is filled.
- Yes, no or not stated, in a form: a select with an empty option, "Sí" and "No", two per row.
- The button may sit beside a one-line field, as in "Ajustar". In the chat it is a square of 52 with an arrow, named
  "Enviar" for screen readers, and the label "Mensaje" is only for them too.
- **Cost line:** a hint under the control that can spend: the cost if the button doesn't say it, what it includes and
  the balance. Two lines at most at 390. A free or paid action never shows a price.

### Card, list and facts

- A card has no border. Never put a card inside a card.
- Rows in a card are separated by a `line`. A list of listings, purchases or alerts is one card with rows.
- A fact is its label on the left and its value on the right in weight 600. A missing one reads "no indicado"
  in italic `muted`.
- Yes or no facts that are missing share one row: their names on the left, one "no indicado" on the right. The
  names wrap; the value doesn't.
- Districts and similar short lists are plain text in a row, not pills.

- **Stacked facts** (`ListingFacts` with `stacked`): for sentences. The label is 14 `muted` above, the value
  16 in weight 600 below, with a `line` between rows.
- **Pack row:** a radio row at least 56 tall: "N créditos" in Gabarito 700 at 18 with the price per credit
  below in `muted` 14, and the price in Gabarito 700 at 20 at the right. Signed out, the same row without the radio.
- **Buying layout:** on desktop `/creditos` has two columns under the title, 480 for the packs and button and
  the rest for "Antes de pagar", 32 apart. The button fills its column.
- **Button with an amount:** a primary button may carry the price it charges and the site where it is paid
  ("Pagar S/ 9.90 en Mercado Pago"), in one line at 390.
- **Purchase layout:** under the title, a purchase page keeps one column of at most 520. A value may have a
  second line in `muted` 14, as the seller's RUC.

### Needs, saved

Two cards: "Obligatorio" and "Deseable". Each need has a diamond before it, solid for a must-have and hollow
for a nice-to-have. On desktop they sit side by side, 3 to 2.

### Home in the shortlist

- **Phone:** photo or tile of 88 in the top left corner, with the number on a 28 `card` square over it. To its right,
  in this order: the district; "Compartido por", on one line, if shared; where it was if it moved ("Antes:
  2.º", "Nuevo en la lista"), in 14, weight 600; the monthly cost; the prices the cost leaves out. Below, full
  width: "Por confirmar", the main reason, "Ver detalles".
- With photos, the link counts them: "Ver detalles y 12 fotos", or "Ver detalles y foto" when there is one.
- **Desktop:** photo or tile 152 wide and as tall as the card, number on a 38 square. The cost and the prices under it
  go in their own column of 260, aligned right.
- The number is Gabarito 18, or 23 on desktop. "Costo al mes" is a `muted` 14 label above the cost.
- The monthly cost is the biggest thing on the card. "(incompleto)" is always next to it or under it, in 14. A
  cost "sin calcular" is Figtree italic 21 in `muted`.
- **Prices the cost leaves out:** the original price of a converted one ("Alquiler US$ 620") or a missing one
  ("Mantenimiento no indicado"). Fact rows in 15 under the cost, without lines between them.

**For sale (#177):** the same card. A small "En venta" label on `bg-primary` above the title, then the area
and bedrooms. "Precio total" takes the place of "Costo al mes", with price per m² and maintenance as label and
value rows and the taxes note under them. On the phone the price block spans the card below the tile; on
desktop its column is 296 wide. The details are: the questions in a wait box, "Lo que cedes", "Por qué
encaja", "Datos del aviso" and the source link.

### What an adjustment changed

A card between the adjust box and the first home:

1. Anything that can't be judged, as plain text.
2. "Cambiamos" as a title of 17, then one line per need: the old value, an arrow and the new value in bold.
3. "Tus opciones quedaron en el mismo orden.", or "Salieron de la lista:" with one line per home.
4. "Deshacer", a text link. If it fails, the error notice goes above it.

If nothing changed, a `wait` notice takes the place of the card: first what can't be judged, then the message.

### Why a home fits

It opens in the same card, in this order:

1. "Por confirmar" in a `wait` box, with solid diamonds.
2. "Lo que cedes", with hollow `danger` diamonds.
3. "Por qué encaja", with solid `primary` diamonds.
4. The source link, a `line` and "¿Lo visitarías?" with Sí and No on the same row, the reason and "Guardar
   respuesta" (secondary). At most 380 wide on desktop.
5. "Ver más datos", a text link that opens the other facts as rows with a `line` between them, also at most
   380 wide. The 44 of the link is its space: add none above or below it.

On desktop the first three are columns. While open, the photo or tile stays 152 tall.

### Comparison

- One `card` table with a photo or tile and the district on top of each column, 4 apart. The tile stays under the photo and shows if it fails. Tiles and photos are square on a phone
  and 130 tall on desktop, 110 with 4 or 5 homes.
- The name of each row goes above its values, in `muted` 14, so columns get the full width on a phone.
- "No cumple" is written in `danger` bold under the value. Never colour alone.
- "(incompleto)" goes under the amount in 14, regular. A cost "sin calcular" looks like "no indicado".
- **4 or 5 homes on a phone:** row names and values 13, "No cumple" 12, 4 at the sides of each cell. The
  amount of the monthly cost is 14 and doesn't break. "(incompleto)" is 12, with a soft hyphen after "incom",
  because it is wider than the column. It fits 5 columns in 350 without scrolling sideways. Below 390 wide,
  the amount and the district are 12. On desktop: values 16, cost 26.

### Chat

The start page. A thread at most 860 wide, 10 between messages on a phone and 12 on desktop, with the message bar
at the bottom of the screen. In order: the greeting, earlier messages, the latest message with its answer, and a row
of text links. The h1, "Chat con encaja", is only for screen readers. When homes arrive, the message that asked
for them goes to the top; a message without homes only scrolls into view.

- **Bubble:** 12 corners, 10 by 14 inside, at most 88% wide, or 70% on desktop.
- **encaja:** on `card` at the left, with the corner of 4 at the top left. Above the first one, its name in `muted` 14
  bold with a petal tile of 22. A question is a `wait` bubble and a failure an error one.
- **The person:** `primary` at the right, with the corner of 4 at the bottom right and "Tú:" for screen readers.
- Cards, buttons and homes sit in the thread, outside the bubbles. A button in the thread is secondary: the
  primary one sends the message.

### Answer line

One sentence in a bubble under a message, weight 600, `role="status"`: the progress, then the result. Code writes it.
An earlier one turns `muted`, weight 400, and its cards leave.

### Understood

A card at most 520 wide: "Entendimos" with the link to the form on the same row, then the needs as a wrapping list,
solid diamond for a must and hollow for a wish, under the labels "Obligatorio" and "Deseable". Notes are `wait`
notices inside it. The saved needs use the same card, titled "Lo que buscas".

### Why the homes are in this order

In the chat:

- **"Cómo los ordenamos"**, with two homes or more, above the homes: a bold title and the order in plain words, with a 4 `primary` bar on the
  left and no box, at most 640 wide.
- **In each home**, under the cost: with two homes or more, one bold sentence that says why it is in its place. Then, open, "Por confirmar",
  "Por qué encaja" with up to three reasons, and "Lo que cedes". They look as in "Why a home fits", one under
  another. "Ver detalles" keeps the other reasons, as "Más razones", with the source and the visit question.

### Notices

- **Needs the person** (a question, not enough credits, a pending payment): `wait` box, weight 600.
- **Error:** `danger-tint` box with a 4 `danger` bar on the left.
- **Done:** one plain sentence. No box, no green, no toast.

### Equipment, built (#150)

"Equipamiento" is one group with a line per thing: "Amoblado", "Refrigeradora", "Lavadora". "Amoblado" leaves its own
row and moves into it. Another appliance is one more line in the group, never a new row outside it.

- **Needs form:** the last group of the card, after "Mascotas". "Equipamiento" in bold, with "No importa", "Deseable"
  and "Obligatorio" repeated on its line. Under it, one radio row of 48 per thing, in regular weight, without a
  `line` between them.
- **Understood:** the things of one priority are one item: "Equipamiento: amoblado, lavadora".
- **Why a home fits:** one sentence for all it has: "Está amoblado, con refrigeradora y lavadora." What it lacks goes
  in "Lo que cedes": "No tiene lavadora."
- **Not stated:** what was asked for goes in "Por confirmar", each must-have on its own line and the wished ones together:
  "Amoblado, lavadora: no indicado". What nobody asked for joins the shared "no indicado" row of the facts; with none of
  the three stated, that row says only "equipamiento".
- **Facts of a home:** one "Equipamiento" row with a line per thing. A "no" reads "Sin lavadora", or "Sin amoblar".
- **Form of a listing:** after the other facts, a `line`, the title "Equipamiento" and a select per thing, two per row.
- **Comparison:** one "Equipamiento" row with a line per thing. A must-have keeps its own row on top and isn't repeated
  in the group. A thing not stated reads "Lavadora: no indicado". If a home states none, its cell has one "no indicado".
  A thing that was asked for and is missing reads "Sin lavadora" in `danger` bold, without "No cumple" below.
- **Built without a drawing:** the facts read from a pasted listing use the facts row above, 4 or 5 homes compared on a
  phone use the small sizes of the comparison, and a room gives "Refrigeradora" and "Lavadora" their own "Sí" or "No" row.

### Rooms, built (#90)

The kind of home is said in words, in the title. The words are "Depa entero", "Habitación privada", "Habitación
compartida" and "Tipo por confirmar". It is never "cuarto", because "2 cuartos" also means two bedrooms.

- **Needs form:** "Qué buscas" is the first row of the card, above the column headings, with three radios: "Depa
  entero", "Habitación", "Cualquiera". They wrap on a phone and share a line on desktop. "Habitación" hides
  "Dormitorios" and "Área". "Cualquiera" keeps them, with "Solo cuenta para depas enteros." on "Dormitorios" and
  "No se usa si buscas cualquiera." on "Área" (ADR 0035).
- **Understood:** a sentence above the needs, with the kind in bold: "Buscas **un depa entero**.", "Buscas **una
  habitación**." or "Buscas **un depa entero o una habitación**."
- **Title of a home:** the kind and the district, in place of the district alone: "Habitación privada en San Isidro".
  The size stays the same and it may take two lines.
- **Kind not stated:** the title says "Tipo por confirmar en Miraflores". When a whole home is wanted, the `wait` notice
  says "Por confirmar: si es un depa entero" and, open, "Depa entero (obligatorio): no indicado". In a search for either,
  the shared "no indicado" row has "Depa entero o habitación" instead. It doesn't change the order (ADR 0035). Homes from
  `encaja_homes_v1` are whole homes, because that view leaves rooms out: they say "Depa entero".
- **Facts of a room:** "Servicios incluidos", "Baño" ("Privado" or "Compartido"), "Amoblado", "Refrigeradora", "Lavadora",
  "Mascotas", "Estadía mínima" and "Personas en el depa", one fact row each in "Ver más datos". What isn't stated joins the shared
  "no indicado" row. There is no row for bedrooms.
- **Advertiser's condition:** a sentence before the source link, with the condition in bold: "El aviso pide: **solo
  mujeres**."
- **Few or none, in the chat,** when the search accepts rooms: a bubble says it: "No encontramos habitaciones en San Isidro." or "Solo encontramos 1
  habitación en San Isidro." After it, and after the homes if there are any, one card titled "También puedes ver" with
  none or "Para ver más" with a few. Each row is a text link and a `muted` 14 line: "Habitaciones en Lince", "4 avisos
  hasta S/ 1,200"; "Depas enteros en San Isidro", "Desde S/ 1,900: pasan tu máximo".
- **Form of a listing:** "Qué se alquila", after "Si no lo sabes, déjalo vacío.", with the radios "Depa entero",
  "Habitación privada", "Habitación compartida" and "No sé", in two columns on desktop. For a room, the hint "Área: la de
  la habitación, no la del depa." goes below and "Dormitorios" is hidden.
- **Comparison:** the column name is the kind, with the district below in `muted` 14. A room's "Dormitorios" reads "no
  aplica", in the look of "no indicado". With a room among the homes, the facts of a room get a row each, after the
  others, plus "A quién se alquila" with "El aviso pide: solo mujeres". A need that already has a row isn't repeated.
  A whole home's "Baño" and "Personas en el depa" read "no aplica" unless its listing states them.
- **Still open / follow-ups (filled with existing patterns in E3):** correcting room-only facts in `/avisos` form
  (stored values are preserved on edit), and 4 or 5 homes on a phone in the comparison table.
  `shared_unclear` displays "Tipo por confirmar"; `billsIncluded` shows "Sí" / "Algunos" / "No"; `"indistinto"` shows in
  "Ver más datos" as "A quién se alquila: Indistinto"; `currentHousemates` and `maxOccupants` share "Personas en el depa"
  (e.g. "2 (máximo 3)"); "few" is `matchConfig.fewMatches` (3).

### Sticky action bar

In the comparison picker, and in the chat, where it holds the field, its button and the hints. In the chat it is
always there: while an answer is on its way, the field and the button are disabled, the example text in the field is
`foreground`, and focus comes back when the answer arrives, unless the person moved it. It uses `position: sticky`, never
`fixed`, so it doesn't cover the footer. `card` with a `line` on top, across the full width, and room for the phone's
bottom edge (`env(safe-area-inset-bottom)`).

### Sign-in window

Clerk draws it. In `src/app/layout.tsx` set `appearance.variables` from the `--page-*` variables:
`colorPrimary`, `colorPrimaryForeground`, `colorDanger`, `colorForeground`, `colorMutedForeground`,
`colorBackground` (card), `colorInput` (card), `colorBorder` (muted), `colorRing` (focus), `fontFamily` and
`borderRadius` (8). Check it in dark too.

### Self-updating page

A status that changes without the person says so in a sentence, has a manual secondary button, and moves focus
to the h1 when it changes. No spinner.

## States

| State             | What it looks like                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focus             | 3 ring in `focus`, 2 away from the element, with `:focus-visible`. Never removed                                                                   |
| Busy              | The button says it ("Comparando…"), `line` fill, `foreground` text, disabled. No spinner                                                           |
| Disabled          | Same look as busy. Prefer leaving it enabled and explaining what is missing                                                                        |
| Loading           | The card with `line` shapes for tile, district and cost, and "Cargando…" for screen readers. In the chat, only the answer line says it. No shimmer |
| Reason on its way | "…" in its place, with `aria-busy`. The card doesn't change height                                                                                 |
| Empty             | One sentence and the main action. No drawing                                                                                                       |
| Nothing fits      | The must-have that excluded the most homes in a `wait` box, then the way to change it                                                              |
| Field error       | 2 border in `danger` and one sentence below, joined with `aria-describedby`. What was typed stays                                                  |
| Failure           | Error notice above the button that failed, with `role="alert"`. It says if nothing was charged                                                     |

**Motion.** Colour changes on hover and press take 120 ms. The loose tile on the start page settles into its
gap once. Nothing else moves, and nothing at all with `prefers-reduced-motion`.

## Do and don't

| Do                                                                               | Don't                                                 |
| -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Let the price be the biggest thing about a home                                  | Add scores, stars, badges or percentages              |
| Use `wait` only for what the person must check or do                             | Use yellow to decorate or to sell                     |
| Say it in words and also in colour                                               | Rely on colour or on a tile to tell things apart      |
| Keep one filled action per screen. A chosen Sí or No is an answer, not an action | Make two filled buttons compete                       |
| Show the home's tile when it has no photo or the photo fails                     | Use stock photos, house icons, emoji or illustrations |
| Use a component from here, or add it here first                                  | Copy a string of classes from another screen          |
| State prices in words and figures                                                | Add payment logos, lock icons or "seguro" seals       |

## Building it

In order, each one its own pull request, usable on its own. Each shows screenshots at 390x844 and 1280, light
and dark, and keeps the existing tests passing.

1. **Base.** Tokens, fonts, header, footer, sign-in window, and the shared page, button, link, field, card and
   notice components. Every screen uses them for its title, buttons and fields. This alone changes how the
   whole app looks.
2. **Tiles and start page.** The tile component with its tests (same id, same tile), the logo and `/`.
   "Encuentra el depa que encaja contigo." becomes the title, because the logo already says encaja, and the
   link becomes the primary button.
3. **Shortlist.** `/opciones` with the home card, why it fits, the visit question and its loading, empty and
   paid states. With 4 homes and one opened it stays within two phone screens (1,688), with "Ver más datos"
   closed and one incomplete cost.
4. **Comparison.** `/comparar`: picker, sticky bar and table, checked with 2, 3 and 5 homes, one with an
   incomplete cost.
5. **Needs and listings.** `/necesidades` and `/avisos`, including the fact form and the duplicate question.
6. **The rest.** `/cuenta`, `/creditos`, `/compras/[id]`, `/alertas`, `/terminos`, `/reclamos` and the
   development page `/pago-de-prueba`. Then remove any repeated classes that are left.
