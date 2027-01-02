# Design system: Patio

How encaja looks. [Screens](design.md) says what each screen is for and always wins: this document changes the
look, not the content or the flow. Read both before an interface story.

## The idea

The tiled patio of an old Lima house, and the rooms around it. A green band holds the title of every page, cards
sit over its edge, and a tiled floor closes the page. Each home gets a tile, and that tile follows it from the
shortlist to the comparison. When a home has photos we may show, the first one takes the tile's place in the
shortlist, the chat, the alerts and the comparison, at the same size.

What can be tapped looks like it: a button has an outline or a solid bottom edge, an icon where it helps, and a
change for every state. Mustard means "do this": one per screen.

The product is about a piece that fits. The start page shows it: a floor with one gap, and the tile that finds
its place there, above the chat. encaja's name in the chat carries one of its tiles.

## Colour

Use the token, never the hex value. Light and dark follow the device; there is no switch.

| Token            | Light       | Dark        | Use                                                                              |
| ---------------- | ----------- | ----------- | -------------------------------------------------------------------------------- |
| `background`     | `#e8eee7`   | `#111b18`   | The page                                                                         |
| `card`           | `#fbfcf9`   | `#1a2824`   | Cards, fields, secondary buttons, phone menu, table                              |
| `foreground`     | `#15241f`   | `#edf2ec`   | Text                                                                             |
| `muted`          | `#4c5d56`   | `#a9bab2`   | Hints, labels of a value, "no indicado", borders of fields and secondary buttons |
| `primary`        | `#17594a`   | `#8fd0b8`   | Links, quiet buttons, the chosen option, markers. Not the main button            |
| `on-primary`     | `#ffffff`   | `#0d211b`   | Text on `primary`                                                                |
| `tint`           | `#e4ece8`   | `#263933`   | Hover of a secondary button or a menu row                                        |
| `tint-strong`    | `#d2dfda`   | `#2f463f`   | District chips, hover of a quiet button, current row of the menu                 |
| `band`           | `#17594a`   | `#14473b`   | Top bar and title band                                                           |
| `on-band`        | `#ffffff`   | `#ffffff`   | All text on `band`, hints too                                                    |
| `action`         | `#e2a82e`   | `#e2a82e`   | The main button                                                                  |
| `action-hover`   | `#edb845`   | `#edb845`   | Its hover                                                                        |
| `action-pressed` | `#d0961f`   | `#d0961f`   | Its press                                                                        |
| `action-edge`    | `#a8721a`   | `#a8721a`   | Its outline and bottom edge                                                      |
| `on-action`      | `#15241f`   | `#15241f`   | Text on `action`                                                                 |
| `line`           | `#c3cfc5`   | `#34463f`   | Dividers, loading shapes, outline of a disabled button. Never text               |
| `wait`           | `#f7dc97`   | `#5a4413`   | "Por confirmar" and whatever needs the person                                    |
| `on-wait`        | `#4a3300`   | `#ffe5a6`   | Text on `wait`                                                                   |
| `danger`         | `#9d3522`   | `#ff9c86`   | "No cumple", what you give up, errors, the delete button                         |
| `on-danger`      | `#ffffff`   | `#2b0f08`   | Text on `danger`                                                                 |
| `danger-tint`    | `#f6e3dc`   | `#3a221c`   | Background of an error message                                                   |
| `focus`          | `#a65600`   | `#f4c04d`   | Focus ring only. On `band` it is `#f4c04d` in light too                          |
| `scrim`          | `#0b1f19b3` | `#0b1f19b3` | Behind the open phone menu                                                       |

`tint` and `tint-strong` are `primary` at 10% and 18% over `card`. On `band`, a hover is white at 12% and the
current place is white at 17%.

Tile colours are the same in light and dark and appear only inside tiles: green `#17594a`, cream `#f3efe0`,
mustard `#e2a82e`, brick `#a8412c`, blue `#3b6787`, black `#1d2b27`.

### Contrast

Measured with the WCAG formula. Text needs 4.5, a border or ring that carries meaning needs 3. A new pair gets
measured before it is used.

| Text                         | Light | Dark  |
| ---------------------------- | ----- | ----- |
| foreground on background     | 13.66 | 15.51 |
| foreground on card           | 15.64 | 13.48 |
| foreground on tint           | 13.39 | 10.79 |
| foreground on tint-strong    | 11.74 | 8.95  |
| foreground on danger-tint    | 12.99 | 12.99 |
| foreground on line           | 10.01 | 8.84  |
| muted on background          | 5.92  | 8.67  |
| muted on card                | 6.78  | 7.54  |
| muted on tint                | 5.81  | 6.04  |
| muted on tint-strong         | 5.09  | 5.00  |
| muted on wait                | 5.20  | 4.56  |
| primary on background        | 6.95  | 9.95  |
| primary on card              | 7.95  | 8.65  |
| primary on tint-strong       | 5.97  | 5.74  |
| primary on quiet, pressed    | 5.37  | 4.96  |
| primary on wait              | 6.10  | 5.23  |
| on-primary on primary        | 8.19  | 9.50  |
| on-band on band              | 8.19  | 10.53 |
| on-band on the current place | 5.31  | 6.47  |
| on-action on action          | 7.57  | 7.57  |
| on-action on its hover       | 8.85  | 8.85  |
| on-action on its press       | 6.18  | 6.18  |
| on-wait on wait              | 8.86  | 7.49  |
| danger on background         | 6.01  | 8.67  |
| danger on card               | 6.88  | 7.54  |
| danger on danger-tint        | 5.71  | 7.26  |
| danger on quiet, pressed     | 4.56  | 4.53  |
| on-danger on danger          | 7.08  | 8.81  |
| on-danger on its hover       | 7.99  | 9.40  |
| on-danger on its press       | 10.05 | 5.06  |

| Border, edge or ring                | Light | Dark  |
| ----------------------------------- | ----- | ----- |
| action-edge on card                 | 4.01  | 3.71  |
| action-edge on background           | 3.50  | 4.26  |
| action on band                      | 3.85  | 4.95  |
| outline of a bar button on band     | 4.31  | 5.19  |
| bar under the current place on band | 4.87  | 6.27  |
| focus on background                 | 4.51  | 10.47 |
| focus on card                       | 5.16  | 9.10  |
| focus on wait                       | 3.96  | 5.50  |
| focus on danger-tint                | 4.29  | 8.76  |
| focus on line                       | 3.30  | 5.97  |
| focus on tint-strong                | 3.87  | 6.04  |
| focus on band (`#f4c04d`)           | 4.87  | 6.27  |

- `action` on `card` is only 2.07 in light, so the main button always keeps its `action-edge` outline.
- The focus ring barely differs from some buttons, so the gap of 2 between them always stays.
- `line` on `card` is about 1.5, so it only separates. A field border uses `muted`.
- White on `band` is the only text colour there. `muted`, `primary` and `danger` don't pass on it.

## Type

Two free Google fonts, served by the app through `next/font/google`:

- **Gabarito** 700: the logo, headings, prices, the home's number and comparison column names.
- **Figtree** 400 to 700, normal and italic: everything else.

| Role                           | Phone     | Desktop   | Font     |
| ------------------------------ | --------- | --------- | -------- |
| Page title (h1)                | 36 / 1.05 | 48 / 1.05 | Gabarito |
| Start page title (h1)          | 24 / 1.05 | 36 / 1.05 | Gabarito |
| Balance on /cuenta             | 28 / 1.1  | 36 / 1.1  | Gabarito |
| Price of a home                | 26 / 1.1  | 32 / 1.1  | Gabarito |
| Monthly cost in the comparison | 22 / 1.15 | 32 / 1.15 | Gabarito |
| Section title (h2)             | 22 / 1.2  | 22 / 1.2  | Gabarito |
| Title of a home (h2)           | 19 / 1.2  | 22 / 1.2  | Gabarito |
| Title inside a home (h3)       | 17 / 1.3  | 17 / 1.3  | Gabarito |
| Button                         | 17 bold   | 17 bold   | Figtree  |
| Small button, bar button       | 16 bold   | 16 bold   | Figtree  |
| Option of a segmented control  | 15 / 1.15 | 15 / 1.15 | Figtree  |
| Text, fields                   | 16 / 1.45 | 16 / 1.45 | Figtree  |
| Hint, label of a value, footer | 14 / 1.4  | 14 / 1.4  | Figtree  |
| Facts inside a home            | 15 / 1.45 | 15 / 1.45 | Figtree  |
| Column name, 2 or 3 homes      | 18 / 1.1  | 24 / 1.1  | Gabarito |
| Column name, 4 or 5 homes      | 13 / 1.1  | 20 / 1.1  | Gabarito |

Sizes are in px at the default text size; write them in `rem`. Titles use `-0.01em` letter spacing and
`text-wrap: balance`. Nothing is smaller than 14, except in a comparison of 4 or 5 homes on a phone. A field
is never below 16, or iPhones zoom in. An amount never breaks between "S/" and the number.

## Space and shape

- Between things: 4, 8, 10, 12, 16, 20, 24, 32, 40, 64. Inside a component, use the sizes given for it.
- Page: 20 at the sides on a phone, 32 on desktop. Content is at most 860 wide, centred. The bar, the title band
  and the floors are as wide as the window; what is inside them lines up with the content. Desktop starts at 800
  (`--breakpoint-md: 50rem`).
- 12 between cards; 16 between homes on desktop. 16 inside a card, 22 on desktop, but always 16 in a home card.
- Corners: 16 for cards and the table, 12 for buttons, fields, options, chips and notices, 6 for the "Por
  confirmar" label, 4 for the "En venta" label. A chat bubble has 14 and one corner of 4, on the side of who
  speaks. Nothing is a pill.
- No blurred shadows, gradients or blur. A solid bottom edge of 4 marks a button. The loose tile has its own
  flat shadow. A card differs from the page by its colour.
- Anything to tap is at least 44 tall. The one exception is the source link inside an opened home, at 31.

## Tokens in code

They go in `src/app/globals.css`. The names from before Patio keep their meaning, so a screen that hasn't moved
yet still works; only the main button changes from `primary` to `action`.

```css
:root {
  color-scheme: light dark;
  --page-background: light-dark(#e8eee7, #111b18);
  --page-foreground: light-dark(#15241f, #edf2ec);
  --page-card: light-dark(#fbfcf9, #1a2824);
  --page-focus: light-dark(#a65600, #f4c04d);
  --page-tint: color-mix(in srgb, var(--page-primary) 10%, var(--page-card));
  --page-tint-strong: color-mix(
    in srgb,
    var(--page-primary) 18%,
    var(--page-card)
  );
  /* one line per token in the table */
}

.on-band {
  --page-focus: #f4c04d;
}

@theme inline {
  --color-background: var(--page-background);
  --color-foreground: var(--page-foreground);
  --color-card: var(--page-card);
  --font-sans: var(--font-figtree);
  --font-display: var(--font-gabarito);
  --radius-control: 0.75rem;
  --radius-card: 1rem;
  --breakpoint-md: 50rem;
}
```

- `@theme inline` creates classes, not `--color-*` variables. Outside a class, use `var(--page-primary)`,
  never `var(--color-primary)`.
- The top bar, the title band and anything else on `band` take `on-band`, so the ring inside is yellow. The
  phone menu sits on `card` and sets the normal ring back.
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

**Size.** A home's band shows whole rows of small tiles: two rows of 56 on a phone, two of 70 on desktop. A
comparison column repeats its tile the same way. A square thumbnail (44, 72) is one or two by two tiles. Centre
the pattern and crop it at the sides (`preserveAspectRatio="xMidYMid slice"`). Never one stretched tile.

**Photo.** It fills the tile's box, cropped to cover it, with the number on top, so a home with a photo and one
without line up. The box is a wide strip, so centre the crop; the whole photo is one tap away, in the viewer. In
an open card on desktop the box with a photo is 240 tall instead of 140. Until it arrives, the box is flat
`line`. If it fails or takes more than 4 s, the home's tile shows in the same box, and nothing moves or says so;
a late photo still takes its place. A home without photos has its tile and no message. Unlike a tile, a photo
has a text for screen readers, which says only whose it is: "Foto del aviso 1, Lince". Only photos near the
screen load, at most 60 KB each.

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
says its number and its home: "Foto 3 de 12 del aviso 1, Lince". "Home titles" replaces the district in the viewer and
in these texts once it is built.

**Logo.** One petal tile in colourway 1, 28 wide, next to "encaja" in Gabarito 24, white on `band`.

**Floor.** Petal tiles of 80: ground `#17594a`, figure `#cfdccb`, accent `#7fa892`, the same in light and dark.
Joints are lines along every tile edge, `#0d3b31` at 35%. It covers the full width of the window in two places:
the top of the start page and the footer. Both have one gap with its loose tile, never cropped at the sides:

1. The gap: one tile's square, `#0b2b24`.
2. The tile that fills it: a petal tile in mustard, cream, brick, lifted 13 right and 18 up and turned 9
   degrees, over a shadow of `#0b2b24` at 45%, turned with it.

On the start page, after 0.8 s the tile slides, turns and settles into the gap in 1.4 s while the shadow fades,
once, and stays. With `prefers-reduced-motion` it stays lifted. In the footer it never moves.

**Start page.** The floor sits under the bar, 190 tall on a phone and 240 on desktop. "Encuentra el depa que
encaja contigo." stands at its bottom on a plate in `background`: at the left edge on a phone, with a corner of
16 at the top right; lined up with the content on desktop, with both top corners of 16. It is a title, not a
landing hero. When a conversation starts, the title leaves; the floor leaves too on a phone and shrinks to 100
on desktop. For a returning visitor (saved needs, signed in or not), there is no floor band above the chat on
a phone or on desktop; the title stays for screen readers.

**Where tiles go.** Homes, the logo, the two floors, the comparison picker, and the links to a place: the three
rows of `/cuenta` and the shortcuts of the start page. Each place always has the same tile. Never behind text,
as an icon inside a button, as a divider, or in an empty, not found or failure state: the footer's floor is
already on those pages.

**Project stage.** A new project's home tile keeps its motif and colourway and shows how much is laid: every
cell ("Entrega inmediata", or no stage stated), the second and third of the four ("En construcción"), or none
("En planos"). A cell not yet laid is cream `#f3efe0` with the motif's lines in `#17594a`. The stage is also
written on the card.

## Outside the app

Browser tabs, phone home screens and shared links show encaja without its pages around it. These files are fixed
images in `src/app/`, the same in light and dark:

| File                                          | Size          | Shows in                                   |
| --------------------------------------------- | ------------- | ------------------------------------------ |
| `icon.svg`                                    | any           | Browser tab                                |
| `favicon.ico`                                 | 16, 32 and 48 | Older browsers, search results, assistants |
| `apple-icon.png`                              | 180 by 180    | Phone home screen                          |
| `opengraph-image.jpg` and its `.alt.txt` text | 1200 by 630   | Link preview: WhatsApp, Facebook, X, Slack |

**Icon.** The logo made simpler, because its diamonds blur at 16. Ground `#17594a`, four wide cream petals
`#f3efe0`, one mustard centre `#e2a82e` of radius 15.6 in 100, corners of 16. The phone icon has a square, opaque
ground and the drawing at 84%, because the phone rounds the corners itself. Only for these files: inside the app the
logo keeps its diamonds.

**Link preview.** A generated picture of our own floor, seen from above, as real cement tiles: the gap in the
middle and the loose mustard tile over it. Below it, on a centred plate in light `background` 600 wide with top
corners of 32, the logo and "Encuentra el depa que encaja contigo." in Gabarito 48. Everything that matters stays in
the central 630, because WhatsApp may crop it to a square. At most 300 KB. Every page shares this one image.

This is the only generated picture. It shows tiles and nothing else: never a home, a room, a building or a person,
which could pass for a real advert. The app's own pages keep the drawn floor, which is sharper, lighter and moves.

## Components

Shared ones live in `src/components/`. Today each screen repeats its own classes; a slice replaces them with
these.

### Top bar

On `band`, at least 64 tall, with the logo at the left. It scrolls away with the page.

|         | Signed in                                                            | Signed out          |
| ------- | -------------------------------------------------------------------- | ------------------- |
| Desktop | Buscar, Opciones, Guardados, Necesidades, Alertas · Mi cuenta, Salir | Guardados, Ingresar |
| Phone   | Mi cuenta, menu button                                               | Guardados, Ingresar |

- **Places** (`/`, `/opciones`, `/guardados`, `/necesidades`, `/alertas`): white, weight 600, 44 tall, 10 at the sides,
  corners of 12. Hover: white at 12%. The current one has white at 17% and a bar of 3 in `#f4c04d` under its
  name, with `aria-current="page"`.
- **Buttons:** 46 tall, white 16 bold, with a 1.5 outline of white at 63%. Hover: white at 12%. On its own page
  the button is filled white with `#17594a` text.
- **There is no account menu.** "Mi cuenta", with a person icon, goes straight to the page. "Salir", with a door
  icon, is its own button beside it. Both always show their words on desktop.
- "Ingresar" is a small main button. It is the only thing in mustard on the bar.
- "Conectar IA" is in the phone menu, only with assistant access on. Its name for screen readers is "Conectar IA:
  Agregar a Claude o ChatGPT". "Alertas" shows only when alerts are on.
- The full bar needs 851, so it starts at 900, not at 800. Below that it is the phone bar.
- Under 360, signed out, "Guardados" drops to a second row at the right. Under 340, signed in, "Mi cuenta"
  shows only its icon and keeps its name for screen readers.
- With accounts off, the bar has "Guardados" and no account buttons.

### Phone menu

The button is a square of 46 with three lines, named "Abrir menú", with `aria-expanded` and `aria-controls`.
Open, it shows a ✕ and is named "Cerrar menú".

- The menu hangs from the bar, on `card`, full width, with bottom corners of 16, over the page and a `scrim`.
- Rows are 52 tall, 17 in weight 600, with an icon of 20 in `primary`. Three groups with a `line` between them:
  Buscar, Opciones, Necesidades, Alertas; Tus avisos, Comparar, Conectar IA; Salir.
- The current place has `tint-strong` and a `primary` diamond at the right.
- It closes with ✕, Esc, a tap outside or on a row. Focus goes to the first row and comes back to the button.
  The page behind doesn't scroll or take focus.

### Title band

The bar's colour goes on behind the page title, so they read as one piece. Every page except `/` has it.

- Inside: 18 above the title and 56 below; 28 and 72 on desktop. The first card overlaps it by 32, or 40 on
  desktop.
- The h1 is white. Under it there is room for one sentence, in white 16, at most 640 wide, and for one action: a
  main button (`/cuenta`) or a white quiet one ("Elegir otros"). On desktop the action goes at the right.
- What overlaps the band is always a card or a notice with its own background, never bare text. A page with no
  card first puts its first line in the band.

### Footer

- A floor 120 tall, and over its lower 40 a plate in `background` as wide as the content, with top corners of 16.
- On the plate, links in `foreground` bold, 44 tall: "Cuánto cuesta", "Conectar IA", "Términos", "Libro de
  reclamaciones". Two columns on a phone, one row on desktop. The last two need a seller, and "Conectar IA"
  assistant access.
- Then, in `muted` 14, "Software libre (AGPL-3.0). Código fuente". The source link is underlined, in
  `foreground`, and shows on every page: the licence requires it.
- On the start page there is only the plate, without the floor: the page already has one at the top.

### Buttons

All of them: Figtree bold 17, corners of 12, 8 between icon and text, one line. 52 tall with 20 at the sides;
the small size is 46 tall, 16 bold, 14 at the sides. A bottom edge of 4 says "press me" and goes away while
pressed, without moving the text.

| Kind         | Look                                                                          | Use                                               |
| ------------ | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| Primary      | `action` fill, `on-action` text, 1.5 outline and bottom edge in `action-edge` | The one main action of the screen                 |
| Secondary    | `card` fill, `foreground` text, 1.5 outline and bottom edge in `muted`        | Another action with weight, "Cancelar", "Ajustar" |
| Quiet        | `primary` text, no outline, 12 at the sides. White on `band`                  | "Ver detalles", "Cambiar", "Agregar un aviso"     |
| Danger       | `danger` fill, `on-danger` text, bottom edge of `danger` with 30% black       | Only the final step of deleting something         |
| Danger quiet | `danger` text, no outline, bin icon                                           | Opens the confirmation: "Eliminar mi cuenta"      |

| State    | Primary                                                                                                                 | Secondary              | Quiet                      | Danger                   | Danger quiet              |
| -------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------- | ------------------------ | ------------------------- |
| Hover    | `action-hover`                                                                                                          | `tint`                 | `tint-strong`              | 12% `foreground` in it   | `danger-tint`             |
| Pressed  | `action-pressed`, no edge                                                                                               | `tint-strong`, no edge | `primary` at 24% on `card` | 25% black in it, no edge | `danger` at 25% on `card` |
| Focus    | 3 ring in `focus`, 2 away from the element, with `:focus-visible`. Yellow on `band`. Never removed                      |
| Busy     | The turning diamond, then the text ("Comparando…"). Keeps its colour, loses the bottom edge, disabled, `aria-busy`      |
| Disabled | No fill, `muted` text, `line` outline (none on quiet buttons). Prefer leaving it enabled and explaining what is missing |

- **Busy:** the button keeps its colour and says what it does ("Guardando…") after a diamond of 18 that turns
  once every 1.2 s. It is disabled and has `aria-busy`.
- Draw the outline with `border` and the edge with an inset shadow, so the outline is still there in
  high-contrast mode.
- A primary button is full width on a phone. On desktop it fits its text, with a minimum of 240.
- A quiet button lines its text up with the content: pull it 12 to the left.
- A link that looks like a button uses the same component as the button. An underlined link is only for words
  inside a sentence, and for the source link: 2 thick, 4 below, thicker on hover.
- A primary button may carry the price it charges ("Pagar S/ 9.90"). One line at 390, or shorten the label.

### Icons

Drawn as SVG in one component, without a library: a box of 20, lines of 1.8 with round ends, no fill,
`currentColor` and `aria-hidden`. The words are always there; only four buttons are an icon alone and have a
name for screen readers: send, the phone menu, the ✕ of a chip and "Mi cuenta" under 340.

| Icon                          | Where                                                     |
| ----------------------------- | --------------------------------------------------------- |
| Person, door                  | "Mi cuenta", "Salir"                                      |
| Three lines, ✕                | Phone menu; the ✕ also on a chip                          |
| Magnifier, list, pencil, bell | Buscar, Opciones, Necesidades, Alertas in the menu        |
| Plus, two columns, plug       | Tus avisos and anything that adds; Comparar; Conectar IA  |
| Pencil, circular arrow        | "Cambiar", "Corregir"; "Empezar de nuevo", "Elegir otros" |
| Chevron down                  | Opens something in place, "Ver 15 más". Up when open      |
| Arrow right, arrow up         | The main button that goes to another page; send           |
| Arrow out of a box            | A link that leaves encaja                                 |
| Bin, copy, tick               | Deleting; copying the address; the chosen "Sí" or "No"    |

At most one icon per button. A home, a price or a fact never has one.

### Segmented control

For one choice among two or three short options: rent or buy, what kind of home, how much a need matters.

- Separate buttons of the same width, 6 apart, at least 44 tall, 15 in weight 600, corners of 12. Free ones are
  on `card` with a 1.5 `muted` outline. The chosen one is filled with `primary` and has no outline.
- They are real radios in a `fieldset` with a `legend`, hidden but covering the button, so arrow keys and the
  label work. The ring goes around the option. In high-contrast mode the chosen one keeps a thicker border.
- **How much a need matters:** "No importa", "Deseable", "Obligatorio". Budget, district, bedrooms and area have
  only the last two. Full width under the name on a phone; at the right of the name on desktop, 380 wide for
  three and 253 for two.
- On a first visit, the group "Operación" sits above the message box, 210 wide, with its hint under it. For a
  returning visitor, "Alquilar | Comprar" moves into the needs card (scrolling with the page), without a hint;
  when "Comprar" is chosen, "Modo compra activo." starts the small line under the message box. Disabled while
  an answer is on its way: `muted` text and `line` outlines, and the chosen one on `tint-strong`.

### Fields

- Label above in bold. Field on `card`, 48 tall, with a 1.5 `muted` border, corners of 12 and 14 at the sides.
- The main text box of a form is 18 with at least 150 of height.
- A placeholder is an example, never the label. A hint goes below, in `muted` 14.
- Checkbox: the browser's own, 20 wide, in `primary` (`accent-color`), in a row at least 48 tall that is all
  tappable.
- Radio in a list, as the credit packs: the same as the checkbox. Two or three short options use the segmented
  control.
- Yes or no: two small secondary buttons side by side with `aria-pressed`. The chosen one is filled with
  `primary` and has a tick.
- Yes, no or not stated, in a form: a select with an empty option, "Sí" and "No", two per row.
- The button may sit beside a one-line field, as in "Ajustar". In the chat it is a primary square of 52 with an
  arrow, named "Enviar" for screen readers, and the label "Mensaje" is only for them too.
- **Cost line:** a hint under the control that can spend: the cost if the button doesn't say it, what it includes and
  the balance. Two lines at most at 390. A free or paid action never shows a price.

### Districts

The chosen ones are chips that wrap, 10 apart. Below them, a field, "Agregar distrito (ej. San Borja)".

- **Chip:** `tint-strong`, weight 600, at least 44 tall, corners of 12, 14 at the left and 8 at the right, with
  a ✕. The whole chip is the button, named "Quitar Lince". Hover and press as a quiet button. After removing
  one, focus goes to the next chip, or to the field if none is left.
- **Adding:** typing opens a list of matching districts under the field, on `card` with a 1.5 `muted` border and
  corners of 12, with rows of 48 and at most 6 in view. It is a combobox: arrow keys, Enter, Esc. Choosing one
  adds its chip and empties the field. With no match it says "Ningún distrito coincide con «…»."
- "Cargando distritos…" and the error notice take the place of the field. A "falta el distrito" error goes under
  the field.
- Only the form has chips. Anywhere else districts are plain text.

### Card, list and facts

- A card has no border. Never put a card inside a card.
- Rows in a card are separated by a `line`. A list of listings, purchases or alerts is one card with rows.
- A fact is its label on the left and its value on the right in weight 600. A missing one reads "no indicado"
  in italic `muted`.
- Yes or no facts that are missing share one row: their names on the left, one "no indicado" on the right. The
  names wrap; the value doesn't.
- Districts and similar short lists are plain text in a row. Chips are only for choosing them in the form.

- **Stacked facts** (`ListingFacts` with `stacked`): for sentences. The label is 14 `muted` above, the value
  16 in weight 600 below, with a `line` between rows.
- **Pack row:** a radio row at least 56 tall: "N créditos" in Gabarito 700 at 18 with the price per credit
  below in `muted` 14, and the price in Gabarito 700 at 20 at the right. Signed out, the same row without the radio.
- **Buying layout:** on desktop `/creditos` has two equal columns under the band, 12 apart: the packs and the
  button, and "Antes de pagar". The button fills its column.
- **Button with an amount:** a primary button may carry the price it charges and the site where it is paid
  ("Pagar S/ 9.90 en Mercado Pago"), in one line at 390.
- **Purchase layout:** under the title, a purchase page keeps one column of at most 520. A value may have a
  second line in `muted` 14, as the seller's RUC.

### Needs, saved

Two cards: "Obligatorio" and "Deseable". Each need has a diamond before it, solid for a must-have and hollow for
a nice-to-have. On desktop they sit side by side, 3 to 2. Below: the primary button to the homes, "Cambiar" as a
secondary one and "Agregar un aviso" as a quiet one.

### Needs form

- One card over the edge of the title band. Each question is a group with a `line` above: its name in bold, its
  segmented control, its fields.
- It starts with "¿Qué operación buscas?", Alquilar or Comprar. When it changes, a `wait` notice under it says
  that the budget isn't reused. To rent, "Qué buscas" comes next.
- To buy, the budget is "Precio total máximo", in dollars unless the person changes it, with its note below. A
  `muted` 14 sentence after the card says what is hidden.
- **Save bar:** the button stays in view in a sticky bar (see "Sticky action bar"), with its hint beside it on
  desktop and below it on a phone.
- With errors, focus goes to the first field with one. The button never blocks a save to hide an error.

### Home card

The same card in the shortlist, the chat and the alerts. One column on a phone, 12 apart. On desktop two
columns, 16 apart, and cards in a row have the same height; an open one takes both columns.

1. **Tile or photo** on top, edge to edge: 112 tall, 140 on desktop. A 2 `card` border goes around the whole
   card, so a green tile doesn't melt into the title band. The number is on a `card` square of 40 in the top
   left corner, in Gabarito 22, with a corner of 12 at its bottom right.
2. **Title**, then the address of a shared home (15, snug lines, two at most until the card is open, with
   "Dirección:" for screen readers only), "Compartido por" on one line, if shared, in `muted` 14; where it was if it moved ("Antes:
   2.º", "Nuevo en la lista"), in 14, weight 600.
3. **Price:** "Costo al mes" as a `muted` 14 label, the amount, and the prices the cost leaves out.
4. **Main reason**, in weight 500.
5. **"Por confirmar"**, as a `wait` label: 15 in weight 600, 5 by 12 inside, corners of 6. It wraps if it is
   long.
6. **"Ver detalles"**, a small quiet button with a chevron, at the bottom of the card. With photos it counts
   them: "Ver detalles y 12 fotos", or "Ver detalles y foto" when there is one. Open, it reads "Ocultar
   detalles", at the end of the details.

- **Map link (#231):** "Abrir en Google Maps" right under the address, before "Compartido por": a small
  quiet button with the arrow out of a box, 46 tall, pulled 12 to the left and 6 up and down so the lines stay close.
  It stays while the card is open. "(lugar aproximado)" follows in 14, regular, and wraps whole to a second line.
  Screen readers also hear ", aviso 2. Sale de encaja, en otra pestaña".
- **No address (#231):** "Dirección: _no indicado_" takes the address's place, in 15, with "no indicado"
  in `muted` italic. On a sale without a map link it hides while open, because the
  seller question says it.
- The price is the biggest thing on the card. "(incompleto)" is always next to it or under it, in 14. A cost
  "sin calcular" is Figtree italic 21 in `muted`.
- **Prices the cost leaves out:** the original price of a converted one ("Alquiler US$ 620") or a missing one
  ("Mantenimiento no indicado"). In 14 under the cost, without lines between them.
- **Open on desktop:** the title goes at the left and the price at the right, on the same row.

**For sale (#177):** the same card, without photos. A small "En venta" label on `primary` (14 bold, 2 by 8
inside, corners of 4) goes 6 above the title, and the area and bedrooms below it. "Precio total" takes the place
of "Costo al mes". Under the amount, three fact rows in 15 with a `line` between them: "Precio del aviso" if it
was converted, "Precio por m²" with the area it uses, "Mantenimiento al mes". Then the taxes note in `muted` 14,
"Por confirmar", the reason, and the button, which counts the questions: "Ver detalles y 3 preguntas al
vendedor". Open on desktop, the price block is a column of 320 at the right, aligned left. While open, the area
line and the "Por confirmar" label are hidden, because the details say it.

On `/opciones` the sentence that says where the adverts come from goes in the title band, under "Tus opciones en
venta". The exchange rate, in `muted` 14, and "Cambiar lo que necesito" close the list.

### Home titles, approved on 2027-01-02, not built yet

A list of one district says "Depa entero en San Isidro" on every card. The street tells homes apart, so it leads the
title. Until this is built, the title and address lines above, and the ones in "Comparison" and "Rooms", hold; then it
replaces them.

**Title.** The first column, left to right, that the advert's stated facts can fill:

| Home            | With a usable street                         | Without it: size                                          | Neither                            |
| --------------- | -------------------------------------------- | --------------------------------------------------------- | ---------------------------------- |
| Whole home      | "Depa en Calle Los Tilos 245"                | "Depa de 2 dormitorios, 85 m²"                            | "Depa entero en San Isidro"        |
| Room            | "Habitación privada en Jr. Las Retamas 310"  | "Habitación privada de 14 m²"; never its bedrooms         | "Habitación privada en San Isidro" |
| For sale        | "Depa en Calle Los Fresnos 520", "Casa en …" | "Casa de 4 dormitorios, 180 m² construidos", or "totales" | "Casa en San Isidro"               |
| Kind not stated | "Tipo por confirmar en Calle Los Tilos 245"  | "Tipo por confirmar, 2 dormitorios, 78 m²"                | "Tipo por confirmar en San Isidro" |

- A shared room says "Habitación compartida". Only one size stated: "Depa de 1 dormitorio" or "Depa de 60 m²". With 0
  bedrooms: "Monoambiente de 32 m²", or "Monoambiente". In the last column, without a district: "Depa entero, distrito
  no indicado".
- It depends only on the home, never on the others in the list, so a home keeps its title on every screen. Two homes can
  still share one.
- Code builds it from stated facts: no AI, nothing guessed, no praise, none of the advertiser's wording.
- Same size and weight as today. It may take two lines. A number never parts from its "m²" or "dorm.".

**Line below.** In 15, snug, weight 500: the district, the bedrooms and the area, without what the title says and
without what isn't stated.

- Street title: "San Isidro · 2 dormitorios · 78 m²"; a room without area, "San Isidro".
- Size title: "San Isidro". No district: "Distrito no indicado". The last column has no line.
- On a sale it takes the place of the area and bedrooms line, and stays while the card is open.

**Address on the card.**

- **Street title:** the closed card doesn't repeat the address. Open, "Dirección del aviso: CA. LOS TILOS 245" goes under
  the line, in 15, whole and as the advert wrote it.
- **Any other title:** the address, or "Dirección: _no indicado_", stays as in "Home card".
- **The renter's own adverts:** the title may use the street, but the card adds no address line. An own sale keeps its
  "Dirección" row in the facts.
- The map link keeps its place and its rules, closed and open.

**Street in the title.** Code tidies a copy of the address; the advert's text never changes.

- The text is cut first: at the first comma, semicolon, parenthesis, " - " or "ref", and at the flat, floor or office
  ("dpto", "int", "piso", "of"), matched as whole words. Then "Alt. cdra. 6 de" before the street, or "cdra. 6" after
  it, becomes ", cuadra 6" at the end. "Nro" and "N°" go.
- Street types read "Av.", "Jr.", "Calle", "Pasaje" and "Malecón".
- Words all in capitals or all in lower case get one capital; "de", "del", "la", "las", "los", "el", "y" and "e" stay
  small unless they come first after the street type. Words with digits go in capitals: "1XX". Roman numerals stay in
  capitals: "Jr. Los Tilos II".
- It adds no accents and no missing numbers.
- **Not usable:** it only names the district; it starts with words like "cerca", "frente", "espalda", "al", "altura"
  (without a block), "entre", "esquina", "zona" or "ref"; it has fewer than 3 letters in a row, more than 48
  characters, or 6 or more digits in a row.

| Advert                            | Title                          |
| --------------------------------- | ------------------------------ |
| "CA. LOS TILOS 245"               | "Calle Los Tilos 245"          |
| "ALT CDRA 6 DE AV LAS CASUARINAS" | "Av. Las Casuarinas, cuadra 6" |
| "av. el sauce Este 1XX"           | "Av. El Sauce Este 1XX"        |
| "Av. Los Olmos 1050 dpto 502"     | "Av. Los Olmos 1050"           |
| "JR LAS RETAMAS 310, SAN ISIDRO"  | "Jr. Las Retamas 310"          |
| "cerca al parque", "SAN ISIDRO"   | not usable                     |

**Short form,** for the comparison's columns, in today's sizes: the column name, and below it in `muted` the kind and
district. The "Dirección" row stays.

| Stated  | Column name           | Below                |
| ------- | --------------------- | -------------------- |
| Street  | "Calle Los Tilos 245" | "Depa en San Isidro" |
| Size    | "2 dorm., 85 m²"      | "Depa en San Isidro" |
| Neither | "Depa entero"         | "San Isidro"         |

**Everywhere else.** Only the cards and the comparison were mocked; these follow the rule in words.

- **Chat and alerts:** the same card, so the same title and line.
- **Photo viewer:** "Aviso 1, Depa en Calle Los Tilos 245" in place of the district, cut at one line so "Cerrar" keeps
  its place. Each photo's text for screen readers names the home the same way.
- **Saved adverts and the comparison's picker:** the title, the district if the title doesn't say it, and the price:
  "Depa de 2 dormitorios, 85 m² · San Isidro · S/ 2,500". A saved sale keeps "En venta" first; in the picker its group's
  heading already says it.
- **The card that confirms a sale advert before saving it:** the same title, with the district below if the title doesn't
  say it, because that card shows it nowhere else.
- **Homes that left the list after an adjustment:** the title, the district if the title doesn't say it, and the cost,
  before the reason.
- **New projects:** no change. Their card and their photo viewer keep the district.
- **Connected assistants:** never the street, because they get no address (docs/design.md). They use the title as if no
  street were stated, then the line: "1. Depa de 2 dormitorios, 78 m². San Isidro".

**States.** The title comes with the home, so it adds none: loading, empty, error and success stay as they are.

**Missing facts the tables don't show.**

- 0 bedrooms reads "monoambiente" wherever the bedrooms go: "San Isidro · monoambiente · 32 m²", "Tipo por confirmar,
  monoambiente, 32 m²", and "Monoambiente, 32 m²" in the short form.
- Without a district, the line under a street title starts with "Distrito no indicado", and the short form says "Depa,
  distrito no indicado" below.
- A sale uses the total area, or the built one if only that is stated, and says which in the title and in the line.

**Additions:** none. The line uses the card's 15 text, and no token or component is new.

### Search near a place, approved on 2027-01-02, not built yet

A place the person names ("cerca al centro financiero") is one more need. It stands where the other needs do, and each
card says how far the home is. Nothing takes the place of the list: no map, no photo of a map, no walking minutes for a
home.

**How a place reads.** Always its official name, with the article Spanish needs: "del centro financiero", "de Av.
Ricardo Rivera Navarrete".

| Where                                                  | Text                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| The need: "Entendimos", "Tu búsqueda", "Lo que buscas" | "A 1 km o menos del centro financiero"                     |
| A change, and a saved search in one line               | "Cerca de: centro financiero, hasta 1 km (obligatorio)"    |
| Card, inside a zone or campus                          | "Está en el centro financiero"                             |
| Card, under 100 m                                      | "A menos de 100 m de Av. Ricardo Rivera Navarrete"         |
| Card, farther                                          | "A unos 300 m del centro financiero", "A unos 1.4 km de …" |

On a card, metres go in steps of 100. From 950 m it is kilometres, with one decimal unless it is zero: "1 km", "1.4 km".
The need, a change and a saved search keep the distance the person gave: "A 350 m o menos de …".

**Needs.** The place comes right after the district, under "Obligatorio" or "Deseable". At the foot of the card, two
small quiet buttons pulled 12 to the left: "Cambiar lugar" and "Quitar lugar".

- "Tu búsqueda" shows the need in its flow of needs and the two buttons in a row of their own below.
- While encaja asks for the budget, "Entendimos" already shows above the question, with the place and without the two
  buttons.
- **"Cambiar lugar"** opens in the same card, above the buttons, after a `line`: "Cerca de" with the place field, then
  the distance and "Buscar" (secondary) on one row, then its cost in `muted` 14. The button now reads "Cancelar", and
  "Quitar lugar" hides.
- **Its cost:** "Usa 1 ajuste." while free adjustments are left. With none, what a new list costs, as in the adjust box.
  Signed out, nothing. "Un poco más lejos" and "Buscar sin el distrito" say the same.
- **"Quitar lugar"** searches again with the district. Without a district there is nothing left to search by, so it
  writes "Sin lugar, en " in the message box and puts the cursor there.

**Place field.** The field and list of "Districts", with one place at a time. The hint inside is "Avenida, zona,
universidad o estación". From three letters it lists up to six places in rows of 56: the name, and its district in
`muted` 14. Arrows, Enter and Escape work as in that list. Nothing matches: "No encontramos ese lugar. Prueba con una
avenida o un lugar conocido." in the list's place. Sent without choosing one: "Elige un lugar de la lista." as a field
error. The distance is a select: "Hasta 200 m", "500 m", "1 km", "2 km", "3 km", "5 km"; a distance the person said that
isn't there joins it in order.

**Results.** In this order:

1. The answer line: "Encontré 4 avisos que quedan cerca del centro financiero." For a returning visitor and on
   `/opciones` it is the heading: "4 avisos cerca del centro financiero". More than 20: "Más de 20 avisos".
2. "Distancias en línea recta: caminando es más." in `muted` 14, once.
3. "Cómo los ordenamos", which now starts "Primero, los que sabemos que quedan cerca." and ends "Entre iguales, por
   distancia, de 500 en 500 m, y luego el más barato." On a phone, when it doesn't fit beside the heading, it goes
   below.
4. The near homes.
5. "Dejamos fuera 5 avisos a más distancia." in `muted` 14. It counts the homes known to be farther and, of those
   without a position, the ones whose district is wholly beyond the distance and the shared ones that state no district.
   A home that is only outside the chosen district doesn't count. None, no sentence.
6. "No sabemos si quedan cerca (2)", a heading of the same size, with "Cumplen lo demás, pero no tenemos su ubicación
   exacta." below. The numbers go on from the near homes, and these cards have no distance.
7. "Ubicación de los lugares: © colaboradores de OpenStreetMap." in `muted` 14, with a link. Also below the form, and
   anywhere else a distance shows.

- **More homes:** the first five count both groups, near ones first, and one "Ver N más" ends the list. If the near
  homes fill the five, "De 2 no sabemos la distancia." in `muted` 14 goes under the button, because the second group is
  still hidden, and 5 goes below it.
- **"Deseable":** there is one list and no second group. A home that is farther stays, with its distance. One without a
  position has no distance line. The answer line is today's, and "Cómo los ordenamos" keeps its start and only takes the
  new ending.
- **A pasted advert** without a position always stays, in the second group.

**Card.** One line of 16 in weight 600, 6 below the map link and above "Compartido por". It stays while the card is
open. It may take two lines. It doesn't say that a position is approximate: the map link says "(lugar aproximado)"
whenever the advert marks it so.

**A place instead of the district.** When an adjustment names only a place, the district goes. The card of changes
starts with "Buscamos alrededor de la avenida, también fuera de San Isidro." ("de la zona", "del lugar" for the rest).
"Cambiamos" has both lines, the place and "Distrito: San Isidro (obligatorio) → sin pedir". Beside "Deshacer", which
undoes both, "Solo en San Isidro", a small quiet button, brings the district back and keeps the place. In the compact
card it goes below the lines.

**When it isn't simple.** `wait` is only for what the person has to answer or check.

| Case                                 | What it says                                                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Several places share the name        | `wait` bubble: "¿Cuál Av. Grau, y cuánto puedes pagar al mes, como máximo?", without what it already knows                                                |
| Still unclear after the answer       | `wait` notice: "No sabemos cuál Av. Grau buscas. Escríbela con su distrito."                                                                              |
| Not found, with a district           | `wait` notice: "No encontramos «av. Los Cipresales». Prueba con una avenida o un lugar conocido." Then "Por ahora, encontré 4 avisos en todo San Isidro." |
| Not found, without a district        | `wait` bubble: "No encontramos «av. Los Cipresales». ¿Cerca de qué otra avenida o lugar conocido, o en qué distrito?"                                     |
| "Cerca a mi trabajo"                 | `wait` bubble: "No sabemos dónde queda tu trabajo. ¿Cerca de qué avenida o lugar conocido está, o en qué distrito?"                                       |
| Too far from the chosen district     | "Av. Ricardo Rivera Navarrete queda a más de 1 km de Barranco." Then "También puedes ver", with "Buscar sin el distrito"                                  |
| No home near                         | "No encontré avisos a 1 km o menos de Av. Ricardo Rivera Navarrete." Then "Un poco más lejos", then the second group                                      |
| Under 200 m, over 5 km               | "Buscamos hasta 200 m: es lo mínimo." or "Buscamos hasta 5 km: es lo máximo."                                                                             |
| "A 10 minutos"                       | "Tomamos 10 minutos como caminando: unos 600 m en línea recta."                                                                                           |
| Minutes by car or bus                | "No podemos calcular minutos en carro o bus. Buscamos hasta 1 km."                                                                                        |
| More than one place                  | The first is used; the others go in "No lo tomamos en cuenta"                                                                                             |
| A saved place that no longer exists  | `wait` notice: "Ya no tenemos ese lugar. Elige otro.", with "Cambiar lugar". It doesn't search wider                                                      |
| To buy, while it is only for rentals | `wait` notice: "Por ahora, la cercanía solo funciona en alquileres."                                                                                      |

- **Choices of the question:** a card under the bubble, up to 520 wide, with up to four rows of 56: the name, its
  district in `muted` 14, and an arrow. A tap writes the start of the answer in the message box, "La de Barranco, hasta
  S/ ", and puts the cursor there. With nothing else to ask, it sends "La de Barranco".
- **"Un poco más lejos":** the card of "También puedes ver", with one row, "Buscar hasta 2 km" and "3 avisos hasta S/
  1,500", and the same cost as "Cambiar lugar" below. It offers the first longer distance with more homes. With one or
  two near homes, the same row comes first in "Para ver más". No longer distance has more: no row.
- The sentences about distance and minutes are normal text, under "Entendimos" or first in the card of changes.

**Before paying.** "4 avisos encajan y quedan cerca del centro financiero." in weight 600, then "De otros 2 no sabemos
la distancia." None near: "Ningún aviso queda cerca del centro financiero." and the same second line. The button and its
hint don't change.

**Needs form.** "Cerca de", with Deseable and Obligatorio, goes between "Presupuesto" and "Distrito". The place field
takes the row and the distance 176 at its right; on a phone, one below the other. Hint: "En línea recta. Con un lugar,
el distrito es opcional." Empty field, no place. With neither: "Elige un distrito o un lugar." as the error of
"Distrito".

**Everywhere else.** Not mocked; these follow the rules above.

- **Alerts:** only homes known to be near, with the card's line. The email adds the same line.
- **Comparison:** a "Cerca de" row after the address: "A unos 300 m", "En la zona" or "no indicado".
- **Saved adverts and saved homes:** no distance, because those lists aren't a search.
- **Connected assistants:** the same need, line and groups, in text.
- **New projects:** no distance yet. Their block says "No sabemos a qué distancia quedan." once. With a place and no
  district, it lists none and says "Todavía no podemos buscar proyectos cerca de un lugar."

**States.** Loading, errors and their "Reintentar" are today's for a search or an adjustment. If the change of place
fails, the error notice goes above "Cerca de" and what the person chose stays.

**Additions:** the place field (it lists one place with its district, and the district field picks several), the card of
choices for a question, and the group heading with a count. All use today's tokens; there is no new colour, size or
icon.

### More homes, built (#230)

Under the fifth home, 12 below the grid (16 on desktop):

1. "Ver 15 más", a secondary button with a chevron down: full width on a phone; on desktop, its text with a
   minimum of 240. The number is how many are left.
2. On a paid list, "No usa créditos." below it, in `muted` 14.

- **Pressed:** the other homes join the same grid, the button and its hint go away, and focus moves to the first
  new home. The page doesn't scroll by itself.
- The homes come with the list, so the button has no busy or failed state.
- In the chat, the new cards are closed, with their main reason, and the answer line still counts the first five:
  "Estos 5 avisos encajan mejor."

### What an adjustment changed

On a first visit, the adjust box is a card over the edge of the title band. What changed is another card between
it and the first home:

1. Anything that can't be judged, as plain text.
2. "Cambiamos" as a title of 17, then one line per need: the old value, an arrow and the new value in bold.
3. "Tus opciones quedaron en el mismo orden.", or "Salieron de la lista:" with one line per home.
4. "Deshacer", a small quiet button. If it fails, the error notice goes above it.

For a returning visitor, it is one compact full-width card between the visitor's message and the heading: no
"Cambiamos" title and no "Ver todo lo que pediste". Each change (old value, arrow, new value in bold), the
homes that left the list, and "Deshacer" on the right (one action). If it fails, the error notice appears in
that card.

If nothing changed, a `wait` notice takes the place of the card: first what can't be judged, then the message.

### Why a home fits

It opens in the same card, after a `line`, in this order:

1. "Por confirmar" in a `wait` box, full width, with solid diamonds.
2. "Lo que cedes", with hollow `danger` diamonds.
3. "Por qué encaja", with solid `primary` diamonds.
4. "Datos del aviso": rows with a `line` between them, for the prices and what the person asked for. "Ver más
   datos", a small quiet button, opens the rest under them.
5. A `line` and "¿Lo visitarías?" with Sí and No on the same row, the reason and "Guardar respuesta"
   (secondary).
6. "Ver aviso original", a quiet button with the arrow out of a box, and "Ocultar detalles". A home with
   several adverts has the advert list instead.

On desktop 2 and 3 are the left column and 4 the right one, 1.2 to 1, 32 apart.

**For sale:** the `wait` box is "Preguntas para el vendedor", each one with its name in bold: "**Cochera
(obligatorio):** no indicado. ¿Incluye cochera o se vende aparte?". There is no visit question.

### Advert list

For a shared home published in two or more adverts. A home with one advert keeps "Ver aviso original".

- "Publicado en 4 avisos" and one row per advert, all shown, with a `line` between them: the arrow out of a
  box and the site's domain, as a `primary` link of at least 46. The same site twice is two rows.
- The advert the card's data comes from goes first.
- Only when the amounts differ: each on the right of its row, dollars in dollars, and above them "El alquiler
  cambia según el aviso." ("El precio…" for sales).
- The closed card says how many: "Ver detalles, 12 fotos y 4 avisos".
- In the photo viewer it sits under the thumbnails.
- In a comparison each column lists the sites, without arrows. With 4 or 5 homes on a phone the column has an
  "4 avisos" button that opens the list under the table, one home at a time.

### Saved homes, built

"Guardar" keeps a home and `/guardados` lists them.

**Icon.** A bookmark: "Guardar" and Guardados in the menu. Filled when the home is saved. The ✕ is also "Quitar".

**Save button.** A small quiet button at the foot of every card of a home or project encaja shows: shortlist, chat and
alerts. In the photo viewer it goes before "Cerrar". An advert the person pasted doesn't have it.

- "Guardar", then "Guardado", with `aria-pressed`. Another press undoes it. Its name for screen readers adds the home's
  title.
- It changes at once, without a busy state, and goes back if saving fails.
- What happened goes under the foot of the card. In the viewer, under its top bar.

| After pressing            | Under the foot                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| Saved                     | "Ver guardados", a link at the right. Signed out: "Solo en este navegador. Ver guardados"      |
| Already 50                | `wait` notice: "Ya tienes 50 guardados, el máximo. Quita uno para guardar este. Ver guardados" |
| Failed                    | Error notice: "No se pudo guardar. Intenta de nuevo."                                          |
| No longer published       | Error notice: "Este aviso ya no está publicado en encaja. No se guardó."                       |
| The browser can't keep it | Error notice: "Tu navegador no deja guardar avisos. Ingresa para guardarlos en tu cuenta."     |

**List, `/guardados`.** "Tus guardados" in the title band and the home cards in their grid, newest first, without
numbers.

- It works without needs, so a card has no reasons, no "Por confirmar" and no questions that come from them. Amounts are
  in the advert's currency.
- "Quitar", a small quiet button, takes the place of "Guardado". It doesn't ask first.
  If it fails: "No se pudo quitar. Intenta de nuevo."
- **Removed:** a `card` row takes the home's place until the person leaves the page: "Quitaste Depa entero en Lince."
  and "Deshacer". Focus goes to "Deshacer", and to the title of the card when it comes back.
- **Price changed:** one line in weight 600 at 14, under the card's amounts: "El alquiler bajó S/ 200 desde que lo
  guardaste: de S/ 2,800 a S/ 2,600". "El precio" for a home for sale, "El precio «desde»" for a project, and "subió"
  when it went up. An amount doesn't wrap. Never on a gone or not loaded home.
- **Gone:** the tile, a `tint-strong` label "Ya no está publicado en encaja", the kind and district ("Habitación en
  Lince", "Aviso en venta en Lince", "Proyecto en Lince") and "Lo guardaste el 12 dic" in `muted` 14. No price,
  address, photo, link or details: only "Quitar".
- **Not loaded:** the same card with a `wait` label, "No se pudo cargar". An error notice over the list says "No pudimos
  cargar 2 de tus guardados. No se han borrado.", with "Reintentar".
- **Signed out:** under the title, "Están solo en este navegador: si borras sus datos, se pierden. Ingresa y pasan a tu
  cuenta."
- **Didn't fit in the account:** a `wait` notice over the list: "3 guardados siguen solo en este navegador: tu cuenta ya
  tiene 50, el máximo. Quita alguno y pasarán a tu cuenta."
- **Loading:** "Cargando tus guardados…" and two blank cards. **Empty:** "Aún no tienes guardados. Toca Guardar en los
  avisos que te gusten." and "Ver mis opciones".

### Comparison

- One `card` table over the edge of the title band. On top, a strip with the photo or tile of each home, edge to
  edge and without gaps: 64 tall on a phone, 110 on desktop. The tile stays under the photo and shows if it
  fails. The kind of home and its district go under each one, until "Home titles" is built.
- "Elegir otros" is a white quiet button in the title band.
- The name of each row goes above its values, in `muted` 14, so columns get the full width on a phone.
- The "Dirección" row follows the districts. A stated address is regular weight, hyphenated, and cut at four
  lines on a phone.
- **Map link (#231):** under each address or "no indicado", the card's link in a smaller size: 14 with
  an icon of 16 on a phone, 16 on desktop (14 with 4 or 5 homes). With 4 or 5 homes on a phone it reads "Google Maps", 12, without an icon;
  screen readers hear all of it. Approximate is "(aprox.)" on a phone and "(lugar aproximado)" on desktop.
- "No cumple" is written in `danger` bold under the value. Never colour alone.
- "(incompleto)" goes under the amount in 14, regular. A cost "sin calcular" looks like "no indicado".
- **4 or 5 homes on a phone:** row names and values 13, "No cumple" 12, 4 at the sides of each cell. The
  amount of the monthly cost is 14 and doesn't break. "(incompleto)" is 12, with a soft hyphen after "incom",
  because it is wider than the column. It fits 5 columns in 350 without scrolling sideways. Below 390 wide,
  the amount and the district are 12. On desktop: values 16, cost 26.
- **Picker:** one card, a row per home at least 56 tall: checkbox, its tile or photo of 44 with corners of 6,
  district and price in weight 600, and who shared it in `muted` 14.

### Chat

The start page. One column under the floor, at most 860 wide, 10 between messages on a phone and 12 on desktop,
with the message bar at the bottom of the screen. On a first visit, in order: the greeting, earlier messages,
the latest message with its answer, and a row of buttons: "Comparar" (secondary) and "Empezar de nuevo" (quiet).
For a returning visitor, there is no greeting and no encaja name, tile or bubbles: top bar, needs card, heading
with "Cómo los ordenamos", homes in two columns on desktop and one on a phone, and the message bar fixed at the
bottom. After an adjustment, the visitor's message and the compact card go between the needs card and the
heading. The h1 is the title on the floor; once it leaves, it stays for screen readers. When homes arrive, the
message that asked for them goes to the top; a message without homes only scrolls into view.

- **Shortcuts:** signed in, on a phone and before the first message, four tiles in a row above the greeting (or
  below the needs card for a returning visitor): Opciones, Avisos, Comparar, Alertas. Each is a tile 1.3 times
  as wide as tall, with corners of 12 and its name below in 14, weight 600. On desktop the bar already has them.
- **Bubble:** 14 corners, 11 by 15 inside, at most 88% wide, or 70% on desktop.
- **encaja:** on a first visit, on `card` at the left, with the corner of 4 at the top left. Above the first
  one, its name in `muted` 14 bold with a petal tile of 22. A question is a `wait` bubble and a failure an error
  one. For a returning visitor, questions and errors keep their notice colours without encaja's name or bubble.
- **The person:** `primary` at the right, with the corner of 4 at the bottom right and "Tú:" for screen readers.
- Cards, buttons and homes sit in the thread, outside the bubbles. A button in the thread is secondary: the
  primary one sends the message. The exception is "Ver mis opciones" for saved needs whose homes aren't open
  yet, the way back for who has saved needs.

### Answer line

On a first visit, one sentence in a bubble under a message, weight 600, `role="status"`: the progress, then the
result. Code writes it. An earlier one turns `muted`, weight 400, and its cards leave.

For a returning visitor, when ranked homes arrive, it is a heading (`h2` with an inner `role="status"` span)
above the homes, not a bubble, and it is not repeated after an adjustment.

### Understood

On a first visit, a card: "Entendimos" with "Corregir" on the same row, a small quiet button with a pencil that
goes to the form, then the needs, one per line, solid diamond for a must and hollow for a wish, under the
labels "Obligatorio" and "Deseable". Notes are `wait` notices below it. The saved needs use the same card,
titled "Lo que buscas", with "Cambiar".

For a returning visitor, the needs flow one after another in one full-width card (1–2 lines on desktop, more on
a phone), starting with the kind of home in bold, with "Alquilar | Comprar" and "Corregir" (on desktop, left
and right of the needs; on a phone, on the first row with the needs below). "Entendimos", "Buscas",
"Obligatorio" and "Equipamiento:" are omitted; must-haves keep filled diamonds and wishes follow "Deseable:"
with outlined diamonds, with screen-reader group labels. Notes about uncovered or ignored needs sit as `wait`
notices below the card.

### Why the homes are in this order

In the chat:

- **"Cómo los ordenamos"**, with two homes or more: on a first visit, a row in a card above the homes, 56 tall,
  in weight 600 with a chevron. For a returning visitor, a small quiet button with a chevron beside the heading;
  it opens the explanation inline between the heading and the homes and closes it again. In both cases the
  explanation is in plain words.
- **In each home**, under the cost: with two homes or more, one bold sentence that says why it is in its place.
  Then "Por confirmar", "Por qué encaja" with up to three reasons, and "Lo que cedes", in view without opening
  the card. They look as in "Why a home fits", one under another. Two columns of homes on desktop here too. "Ver
  detalles" keeps the other reasons, as "Más razones", with the source and the visit question.

### Notices

- **Needs the person** (a question, not enough credits, a pending payment): `wait` box, weight 600.
- **Error:** `danger-tint` box with a 4 `danger` bar on the left.
- **Done:** one plain sentence. No box, no green, no toast.

A notice has corners of 12 and 12 by 14 inside.

### Equipment, built (#150)

"Equipamiento" is one group with a line per thing: "Amoblado", "Refrigeradora", "Lavadora". "Amoblado" leaves its own
row and moves into it. Another appliance is one more line in the group, never a new row outside it.

- **Needs form:** the last group of the card, after "Mascotas". "Equipamiento" in bold. Under it, one row per
  thing, with its name in regular weight and its segmented control, 10 apart and without a `line` between them.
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

- **Needs form:** to rent, "Qué buscas" is the second row of the card, a segmented control: "Depa entero",
  "Habitación", "Cualquiera". "Habitación" hides "Dormitorios" and "Área". "Cualquiera" keeps them, with "Solo
  cuenta para depas enteros." on "Dormitorios" and "No se usa si buscas cualquiera." on "Área" (ADR 0035).
- **Understood:** a sentence above the needs, with the kind in bold: "Buscas **un depa entero**.", "Buscas **una
  habitación**." or "Buscas **un depa entero o una habitación**."
- **Title of a home:** the kind and the district, in place of the district alone: "Habitación privada en San Isidro".
  The size stays the same and it may take two lines. "Home titles" replaces this once it is built.
- **Kind not stated:** the title says "Tipo por confirmar en Miraflores". When a whole home is wanted, the `wait` notice
  says "Por confirmar: si es un depa entero" and, open, "Depa entero (obligatorio): no indicado". In a search for either,
  the shared "no indicado" row has "Depa entero o habitación" instead. It doesn't change the order (ADR 0035). Homes from
  `encaja_homes_v1` are whole homes, because that view leaves rooms out: they say "Depa entero".
- **Facts of a room:** "Servicios incluidos", "Baño" ("Privado" or "Compartido"), "Amoblado", "Refrigeradora", "Lavadora",
  "Mascotas", "Estadía mínima" and "Personas en el depa", one fact row each in "Ver más datos". What isn't stated joins the shared
  "no indicado" row. There is no row for bedrooms.
- **Advertiser's condition:** a sentence before the source link, with the condition in bold: "El aviso pide: **solo
  mujeres**."
- **Few or none, in the chat,** when the search accepts rooms: a bubble says it: "No encontramos habitaciones en
  San Isidro." or "Solo encontramos 1 habitación en San Isidro." After it, and after the homes if there are any,
  one card titled "También puedes ver" with none or "Para ver más" with a few. Each row is one link with an
  arrow at the right, its name in weight 600 and a `muted` 14 line: "Habitaciones en Lince", "4 avisos hasta S/
  1,200"; "Depas enteros en San Isidro", "Desde S/ 1,900: pasan tu máximo".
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

In the comparison picker, in the needs form, and in the chat, where it holds the field, its button and the
hints. In the chat it is always there: while an answer is on its way, the field and the button are disabled, the
example text in the field is `foreground`, and focus comes back when the answer arrives, unless the person moved
it. It uses `position: sticky`, never `fixed`, so it doesn't cover the footer. `card` with a `line` on top, 12
above and below, and room for the phone's bottom edge (`env(safe-area-inset-bottom)`). In the chat and on a
phone it goes across the full width. In the picker and the needs form, on desktop, it is as wide as the card
above, with top corners of 16.

### Account page

- **Title band:** "Tu cuenta", the balance ("4 créditos") and, under it in 14, what the balance leaves out. The
  primary button "Comprar créditos" goes at its right on desktop and below on a phone. While nothing is on sale
  there is no button.
- **Places:** three rows over the edge of the band, 10 apart, three columns on desktop: Alertas, Tus avisos,
  Comparar. Each is one link on `card`, 72 tall, with a tile of 72 at the left, its name in weight 600 and one
  `muted` 14 line. Hover underlines the name.
- **"Movimientos"** and **"Tus asistentes de IA"**, two cards, side by side on desktop. Movements: the last
  four, one line each with its reason, its date in `muted` 14 and the amount at the right, then "Ver todo". "Mis
  compras" opens below, in the same card.
- **"Eliminar mi cuenta"**, danger quiet, alone at the end. It opens a card with a 1.5 `danger` border that says
  what is lost, "Sí, eliminar" (danger) and "Cancelar" (secondary).

### Sign-in window

Clerk draws it. In `src/app/layout.tsx` set `appearance.variables` from the `--page-*` variables:
`colorPrimary`, `colorPrimaryForeground`, `colorDanger`, `colorForeground`, `colorMutedForeground`,
`colorBackground` (card), `colorInput` (card), `colorBorder` (muted), `colorRing` (focus), `fontFamily` and
`borderRadius` (12). Check it in dark too.

### Self-updating page

A status that changes without the person says so in a sentence, has a manual secondary button, and moves focus
to the h1 when it changes. No turning diamond.

## States

| State             | What it looks like                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Focus             | 3 ring in `focus`, 2 away from the element, with `:focus-visible`. Never removed                                                                                   |
| Busy              | The turning diamond, then the text ("Comparando…"). Keeps its colour, loses the bottom edge, disabled, `aria-busy`                                                 |
| Disabled          | No fill, `muted` text, `line` outline (none on quiet buttons). Prefer leaving it enabled and explaining what is missing                                            |
| Loading           | A sentence with the turning diamond on a card, then home cards with `line` shapes for tile, title and price. In the chat, only the answer line says it. No shimmer |
| Reason on its way | "…" in its place, with `aria-busy`. The card doesn't change height                                                                                                 |
| Empty             | One sentence and the main action. No drawing                                                                                                                       |
| Nothing fits      | The must-have that excluded the most homes in a `wait` box, then the way to change it                                                                              |
| Field error       | 2 border in `danger` and one sentence below, joined with `aria-describedby`. What was typed stays                                                                  |
| Failure           | Error notice above the button that failed, with `role="alert"`. It says if nothing was charged                                                                     |
| Page not found    | Title band, then a card with one sentence and "Ir al inicio" as the primary button. No drawing and no "404"                                                        |
| Page failed       | The same, with the sentence as `role="alert"` and "Reintentar" as the primary button. No error code                                                                |

**Motion.** Colour changes on hover and press take 120 ms. The loose tile on the start page settles into its gap
once. The busy diamond turns, also with `prefers-reduced-motion`, because it is the sign that something is on
its way. Nothing else moves, and with `prefers-reduced-motion` nothing else at all: the phone menu opens at once
in both cases.

## Do and don't

| Do                                                                              | Don't                                                 |
| ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Let the price be the biggest thing about a home                                 | Add scores, stars, badges or percentages              |
| Use `wait` only for what the person must check or do                            | Use it to decorate or to sell                         |
| Use `action` for one button per screen, besides "Ingresar"                      | Put mustard on a second button, a link or a notice    |
| Give an action a button and its words                                           | Leave an action as bare text or as an icon alone      |
| Say it in words and also in colour                                              | Rely on colour or on a tile to tell things apart      |
| Keep one primary button per screen. A chosen option is an answer, not an action | Make two filled buttons compete                       |
| Show the home's tile when it has no photo or the photo fails                    | Use stock photos, house icons, emoji or illustrations |
| Use a component from here, or add it here first                                 | Copy a string of classes from another screen          |
| State prices in words and figures                                               | Add payment logos, lock icons or "seguro" seals       |

Each pull request that changes the interface shows screenshots at 390x844 and 1280, light and dark.
