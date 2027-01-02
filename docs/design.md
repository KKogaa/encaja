# Screens

What each screen is for, so it stays simple. Read this before an interface story. **Built** screens exist
today; **not built** names the story that adds them. The story that builds a screen updates its status here.
How everything looks is in the [design system](design-system.md).

## Promises

- **A must-have is never silently broken.** A home known to break one is not in the shortlist. A home that
  might is marked "por confirmar", with the must-have named. The exception is the district: a shared home with no
  known district is not in the shortlist (ADR 0032).
- **A missing fact is shown as missing.** It reads "no indicado". It is never guessed or counted as zero.
- **People pay only for useful results.** No match or a failure costs nothing, and the screen says so.

## Getting around

- **On every page,** signed in: search, options, saved homes, needs and alerts are one tap away in the top bar, with
  "Mi cuenta" and "Salir". On a phone the bar has "Mi cuenta" and a menu with the rest, plus own listings, comparing
  and "Conectar IA".
- **Signed out:** "Guardados" and "Ingresar". The start page leads to the rest, and the footer to "Conectar IA".
- "Salir" is always written, never an icon alone, and never next to the button people use most on a phone.
- **Footer:** what it costs, connecting an assistant, the terms and complaints book once there is a seller, and
  the source code, on every page.

## The screens

### Rent or buy: built (#178)

- **One search at a time** per account, to rent or to buy. A search saved before buying existed is a rental one.
  A sale price is never shown as rent, nor a rent as a price.
- **Choosing:** on a first visit to `/`, an "Alquilar | Comprar" control sits above the message box, renting by
  default and said so; for a returning visitor (saved needs), it sits inside the needs card without a hint, and
  "Modo compra activo." starts the small line under the message box when buying is chosen. A message that says
  which one wins over it. On `/necesidades`, the first question is "¿Qué operación buscas?".
- **Budget:** buying asks for the highest total price, not a monthly amount, and switching never carries the amount
  over. A monthly amount to buy, or a total price to rent, gets one question and no search.
- **Buying hides** rooms and the rental equipment (furnished, fridge, washing machine); pets stay. The homes are on
  `/opciones` (see "Homes for sale") and cost the same credits as rentals.
- **Sales** can be pasted (#182), compared (#179, see "Compare", saved sale adverts included) and alerted about.
- **Connected assistant (#181):** it sends rentals unless it asks for `compra`. Homes for sale say "Precio total",
  come from the renter's own adverts and from sources that allow assistants, and cost the same list as rentals.

### Start: built, `/`

- **Matters most:** anyone recognises a chat at once. encaja greets, the person writes at the bottom, and the
  answer shows in the thread: what we understood, with a button to correct it in the form, how we order the
  homes (it opens on request), and the homes that fit best, each with its first photo if we may show it, why it
  is in its place and its reasons open. Another message adjusts the list.
- **First view:** on a first visit, the greeting says what to write, what comes back and the districts we cover.
  With saved needs (returning visitor, signed in or not), there is no floor band or greeting: a compact needs
  card with "Alquilar | Comprar" and "Corregir" sits at the top, followed by "Ver mis opciones" and "Empezar de
  nuevo" (or straight to the homes when already paid for). On a phone, signed in, four shortcuts go to options,
  own listings, comparing and alerts.
- **Paying:** signed in, one line in the greeting or under the message box says what the next list will use: a free
  adjustment or credits, and the balance. For a returning visitor, free changes left and the AI notice share one
  line ("3 ajustes gratis. Una IA en EE. UU. leerá tu texto."). The answer says so when a credit was used. If the
  cost changed, it shows the new one and waits.
- **Conversation:** only the latest answer shows needs and homes; earlier ones are one line. At most one
  question per message, then the form. It isn't saved: after a reload the page shows the saved needs.
- **Built (#90):** what we understood starts with what is looked for: a whole home, a room or either. In a
  search that accepts rooms, with few or no results, one card offers the same kind in other districts, or whole homes in the same one. It appears only then.
- **Leave out:** feature lists, a tour, pack prices, example messages to tap, avatars of people, typing dots and
  any sentence written by the model; code writes the greeting too. "Cuánto cuesta", in the footer, says where
  the prices are.

### Needs: built, `/necesidades`

- **Matters most:** what is a must-have and what is a nice-to-have. "Corregir en el formulario" on `/` arrives
  here with the form filled from what was read. Without one, the form links to `/`. Both end in the same saved list.
- **The form:** each need has its importance beside it: "Deseable" or "Obligatorio", and "No importa" where a
  need can be left out. Chosen districts are always in view, each removed with one tap, and one field adds more.
  The save button stays in view.
- **Paying:** saving is free. In an account, one line under the button says what seeing the new list will use: a free
  adjustment or credits.
- **Built (#150):** furnished, fridge and washing machine are one group, "Equipamiento", at the end. It
  replaces the furnished row.
- **Built (#90):** the first question is what is looked for: a whole home, a room or either. A room hides
  bedrooms and area.
- **Leave out:** the text box, a chat history, the form and the saved list together.

### Add a listing: built, `/avisos`

- **Matters most:** one box to paste the text. Then the facts we read, with missing ones first. Saved
  listings are one line each, below the box. Balcony, parking and pets read "Sí" or "No", and furnished, fridge and
  washing machine share one "Equipamiento" row; what isn't stated shares one "no indicado" line.
- **By hand and corrections:** one form, in place of the paste box, for typing a listing (rent, currency and
  district are required) or correcting one before or after saving. Corrected facts are named as such.
- **Built (#182):** a pasted advert can be for rent or for sale. A sale is reviewed with "En venta" and its
  total price, never as a monthly rent. By hand, "Alquiler" or "Venta" comes first, on "Venta" for a buying
  search.
- **Rent or sale (#182):** when an advert offers both, or doesn't say what its price is, ask with the two
  prices side by side ("precio total", "al mes"). Nothing is saved until one is picked.
- **Likely duplicate:** same district and bedrooms, area and rent each within 5%. Before saving, ask "merge or
  keep both", with the saved one in one line. Merging keeps one listing and fills what it lacked. With any of
  those facts missing, nothing is asked.
- **Built (#150):** in the form, furnished, fridge and washing machine go together under "Equipamiento",
  in place of the furnished field.
- **Built (#90):** the form asks what is rented: a whole home, a private room, a shared room or not known. For
  a room it doesn't ask for bedrooms, and the area is the room's.
- **Leave out:** the pasted text once it is read, photos, contact details. Entering facts by hand is a link,
  not a second form on the page.

### Shortlist: built, `/opciones`

- **Matters most:** which home to visit first. The start page shows the same list after a message; comparing,
  own listings and alerts stay here. The first 5 homes in order, and the rest on request up to 20, each with its first photo if we may show it, its
  monthly cost, district, main reason and anything "por confirmar". A home without a photo shows its tile and
  doesn't say that something is missing; a photo never changes the order or the price. Shared
  listings are ranked with the renter's own and say "Compartido por" and the source, with "Visto por última vez
  el" and the date on the same line when the home wasn't seen in the last 2 days. When some shared homes couldn't
  be read, one error notice above the list says so, and "No se cobró nada." if a paid result wasn't delivered. A cost without maintenance says it is incomplete; a converted one
  shows the original price. If nothing fits, the must-have that excluded the most homes and a
  way to change it. After an adjustment, what changed comes first.
- **Adjusting:** one short text box above the list. The AI only reads the request; code changes the needs,
  saves them and ranks again. "Más" or "menos" without a number moves the need by 10% by default (`ADJUST_STEP_SHARE`; bedrooms by one); with a number, it moves by that much. What
  changed is listed, a must-have marked "obligatorio", with homes that left and why, and one way to undo. A
  home that moved says where it was. Proximity and anything no listing states gets "no podemos juzgar".
- **Order:** fewest must-haves to confirm, most nice-to-haves met, fewest nice-to-haves broken, complete
  cost before incomplete, lowest monthly cost. A home whose maintenance isn't stated and whose rent leaves at least
  `maintenanceAllowanceShare` of the maximum free is ordered as if its maintenance cost that share; its total is still "por confirmar".
- **Paying:** in an account, one button with its cost shows the homes, with what it includes and the balance below. It stays
  paid for those needs, with the free adjustments set in the config. The adjust box says how many are left or, with none,
  what a new list costs. Signed out, it is free and shows no cost.
- **Built (#90):** each home's title says its kind before the district, in place of the district alone. A
  kind the listing doesn't state reads "Tipo por confirmar".
- **Built (#230), more homes:** the first five show as today. When more fit, "Ver N más" under them shows all
  the rest at once, up to 20 in total, as the same cards in the same order, for rentals, rooms and sales, here
  and in the chat. Five or fewer fit: no button. Homes that break a must-have never fill the list.
  - On a paid list, "No usa créditos." goes under the button: it takes no credit and no included change.
  - The AI orders the reasons of the first five only; the others keep the code's order. No photo is asked for
    until its home shows, and one that fails leaves the tile.
  - They come with the list, so asking for more doesn't load or fail.
  - After an adjustment, a home that left because of the limit "quedó fuera de las primeras 20". At most five
    homes that left are named, followed by "y N más".
  - Alerts, connected assistants, comparing and new projects keep their own limits of five.
- **Leave out:** scores and percentages, every fact of each home, filters, the full list of needs.

### Homes for sale: built (#177), on `/opciones` and `/` for a search to buy (#178)

- **Matters most:** the total price. Each home says "En venta", its total price (never "al mes"), price per m²
  with the area it uses (total or built), area, bedrooms and district, the monthly maintenance apart, and that
  alcabala and notary costs are extra. A converted price shows the advert's price too.
- **Missing facts:** they read "no indicado" and never hide a home. The details open with "Preguntas para el
  vendedor", must-haves first; the link says how many. Balcony, pets and furnished are asked about only when
  the buyer needs them.
- **The list** says, under its title, that it holds only the adverts received from its sources, not the whole
  market.
- **Mortgage estimate (#184):** inside the details, after the advert's facts, when the total price is known.
  A down payment, a term of 10 to 25 years and "Calcular cuota" give a monthly amount labelled "referencial", with
  the loan, the rate, its date and what it leaves out. Without a current rate it says why and shows no form. It asks
  for no income, is never an offer or a TCEA and never changes the ranking (ADR 0037).
- **Leave out:** anything monthly except maintenance and the estimate asked for, photos, the visit question.

### New projects: built (#183), below the homes for sale, on `/opciones`

- **Why apart:** a project's price is the cheapest unit and its facts are ranges, so it is never ranked
  against single homes. The section is called "Proyectos nuevos", says so, and has no rank numbers. It says
  once, not on each card, that taxes and notary costs may be extra.
- **Matters most:** the price after "desde" (never one unit's total, never "al mes"), the stage, the area and
  bedroom ranges and the district. A missing range reads "no indicado". The tile shows the stage: lines only
  ("En planos"), half laid ("En construcción"), laid ("Entrega inmediata").
- **Fit:** each card says in words how the "desde" price compares with the maximum, and never claims that
  larger units fit. A project is left out only when it is known to break a must-have; an unknown district is
  left out when the district is one, as for homes.
- **Photos:** with permission, a project shows them as a home does: the first in the tile's place, all of them with
  the details, and the viewer. Without, or if one fails, the tile stays.
- **Details:** "Preguntas para la inmobiliaria", must-haves first; the link says how many, and how many photos. Nothing
  is sent.
- **Which and how many:** the five cheapest that aren't left out. They are free: they are not part of a paid
  list and never use a credit.
- **Failure and off:** if the projects can't be read, the section says so and the homes still show. Without the
  `extracto-projects` permission, or with no project to show, there is no section.
- **Leave out:** comparison, alerts, the assistant and contacting the developer.

### Each home's address: built (#221)

- **Shared homes** (rentals, rooms and sales) show the address as the advert wrote it, under the title, in the
  shortlist, the chat and the alerts: two lines at most while closed, whole when open. A screen reader hears
  "Dirección:" first.
- **Missing:** the closed card says "Dirección: no indicado", and a sale also asks it among the seller questions.
  An address that says only the district, or one longer than 200 characters, counts as missing. The home stays where
  it was.
- **Compare:** a "Dirección" row after the districts, cut at four lines on a phone.
- **Map link (#231):** "Abrir en Google Maps" under the address, without opening the details, in the
  shortlist, the chat, the alerts and the comparison. It opens another tab. Nothing is sent to Google before that.
  - It searches for the advert's coordinates. When the site marks them as approximate it searches the address
    instead, and uses them only if there is no address. Neither is ever made from the other, and coordinates are
    never shown.
  - An address search adds the advert's district unless one of the address's comma or line parts already is that
    name, ignoring case and accents.
  - With coordinates and no address, the card says "Dirección: no indicado" and keeps the link. With neither, or
    only the district, it says the same without a link.
  - A link to approximate coordinates adds "(lugar aproximado)".
- **Leave out:** the address in alert emails and in connected assistants, an embedded map or a picture of one,
  distances and ordering by street. The renter's own adverts and new projects show none of this.

### Each home's title: approved on 2027-01-02, not built yet

- **Matters most:** telling homes of the same district apart at a glance. The street leads: "Depa en Calle Los Tilos
  245", with "San Isidro · 2 dormitorios · 78 m²" below. Without a usable street, the size; without either, today's title.
- **The same title** in the shortlist, the chat, the alerts, the photo viewer and the saved adverts. The comparison uses
  a short form. The rule and its wording are in "Home titles" of docs/design-system.md.
- **The advert's own address** stays word for word in the open card and in the comparison. The title shows a tidied copy.
- **Leave out:** the street in connected assistants and alert emails, as with the address; facts the advert doesn't
  state; titles written by an AI; any change to the list of adverts of one home.

### Why a home fits: built, inside `/opciones` and `/`

- **Matters most:** whether to visit. In order: what to confirm, what you give up, why it fits, the source
  link, and, for the renter's own listings, one question: would you visit it? It opens under the home in the shortlist, in place of its main
  reason and its "por confirmar" line.
- **In the chat** it is open from the start: why the home is in its place, what to confirm, up to three reasons and what
  you give up. "Ver detalles" opens the rest. **Built (#230):** homes after the fifth show only their main
  reason until opened.
- **All its photos** open with the details, right under the link that counts them, and any of them opens full screen.
  The photo in the tile opens full screen too.
- **The visit question:** yes or no, an optional short reason, one button to save. A failed save keeps what
  was chosen and typed. The answer never changes the ranking.
- **Built (#150):** one reason covers furnished, fridge and washing machine, and one row in "Ver más datos",
  in place of the furnished reason and row.
- **Built (#90):** for a room, "Ver más datos" has the facts of a room and none about the whole home's bedrooms
  or area. Who it is for shows as the advertiser's condition, never as a question to the person.
- **Leave out:** claims without a stored fact, facts that no need or tradeoff uses (behind "ver más"), an
  introduction that repeats the shortlist.

### Compare: built, `/comparar`

- **Matters most:** what is different between 2 to 5 homes, picked from own listings and shared homes from the options. In the picker, a shared home says "Compartido por" and the source on a second line. Must-haves that are broken or unconfirmed come
  first, then monthly cost, then other differences. Those must-haves and any "no indicado" always show, even
  when every home is the same.
- **Saved homes:** they are always offered, under today's code, and come first ("Guardados en alquiler",
  "Guardados en venta", then "Otras opciones"). `/guardados` leads here with "Comparar guardados" while it holds
  a home or a sale. A saved home without paid use isn't offered to an account, and saving changes no price. The page
  says that saved projects aren't compared, and that saved sales need a search to buy.
- **Photos:** each home with allowed photos shows its first one where its tile is; the others keep their tile, and a photo that fails turns into one.
- **Paying:** in an account, the button says its cost, with the balance below. The same homes stay paid, and the screen says so. Shared homes come from paid options and previously paid comparisons. A gone shared home or one without paid use can't be compared: it leaves the list and the selection, the page names it and says nothing was charged. If extracto can't be read, one notice says so and nothing is charged.
- **Adverts of the same home:** if two chosen adverts turn out to be one home, the page says so, keeps the selection and charges nothing. A comparison already paid opens with one column for it, even if it is the only one.
- **Built (#150):** one row for furnished, fridge and washing machine, in place of the furnished row.
- **Built (#90):** each column is named by its kind, with the district below, in place of the district alone. The facts of
  a room (bathroom, bills, minimum stay, who lives there, who it is rented to) have rows only when one of the homes is a room.
- **Built (#179), a search to buy:** the picker has two groups, "En venta" (saved sale adverts, then sales from paid
  options, ranked together with the saved ones, and from previously paid comparisons; without an account, the ranked
  matches) and "En alquiler" (own saved adverts). Choosing from one turns the
  other off and says why; a mixed request sent anyway is refused and charges nothing. A table of sales is tagged
  "En venta" and always shows the total price, the price per m² naming total or built area, the maintenance apart, both
  areas and the age, with "no indicado" for what the advert doesn't say. Under it, one line says taxes and notary costs
  are not included. Rentals compared under a search to buy are not judged on their rent.
- **Leave out:** other rows where every home is the same (behind "ver iguales"), a written summary of the
  table, a declared winner, "Compartido por" inside the table.

### Credits: built, inside `/`, `/opciones`, `/comparar`, `/cuenta`, `/creditos` and `/compras/[id]`

- **Matters most:** the balance, and what an action costs before it is spent. When buying, the full price with
  taxes. A pending payment comes first; on `/creditos`, a failed one too.
- **Buying:** `/creditos` says what one credit pays, each pack's price per credit, and, before paying, who
  sells and when the credits arrive. 1 to 4 packs, smallest first and chosen, and one button that names the
  amount and the payment site. A single pack shows without a choice. Packs are on sale only with a seller configured. While
  nothing is on sale, one sentence says so.
- **Running out:** where credits run out, a button to buy says the lowest price; after paying, the purchase
  page leads back to that screen. It never spends by itself.
- **Purchases:** the purchase page says if it is pending, failed or paid, and is the receipt. A pending
  purchase updates itself and tells the person not to pay twice. The receipt says where it was paid, and
  how when the provider says so.
- **History:** "Movimientos" on `/cuenta` shows the last four changes, and the rest on request. Each change is
  one line with its reason, date and amount. Assistant shortlist charges read "Búsqueda de tu asistente".
- **Refunds:** the purchase page says if one is in process, done or failed.
- **Reversed payments:** the purchase page and "Mis compras" say so. The page adds that the remaining credits
  were removed.
- **Before running out:** `/creditos` is public and linked in every footer. Signed out, it says what a credit
  pays (including, when assistant access is on, that 1 credit pays 10 assistant lists), what is free, the
  credits a new account gets and the packs, with a button to sign in.
- **Leave out:** the balance where nothing can be spent, discounts with a countdown, prompts to buy during free
  actions, badges or savings marks on packs, payment logos or security seals nobody verified, card numbers.
  Older history and receipts open on request.

### Saved homes: built (rent, rooms, sale and projects), `/guardados`

- **Matters most:** returning to shared homes the person saved from `/opciones`, the chat, `/alertas` or the photo
  viewer, with today's facts, photos, repeated adverts and link. A project's price is its "desde". Free, needs no saved
  needs and uses no credits. Up to 50 homes, gone ones included.
- **Without needs:** no reasons and no "Por confirmar". Amounts are in the advert's currency. A home for sale keeps its
  questions about documents and its mortgage estimate.
- **Signed out:** the homes stay in this browser, and the card and the list say so. After signing in, the first page
  with saved homes moves them to the account. What doesn't fit stays in the browser, with a notice over the list; so
  does everything when the move fails, with "Reintentar".
- **A browser that can't keep them:** the card says so and nothing is saved. A copy that can't be read is never
  overwritten.
- **Price changes:** a published home whose rent, sale price or "desde" differs from the one saved says how much it
  went up or down, with both figures. Nothing when the currency differs, a price isn't stated, or the code it was saved
  under was joined into another.
- **No longer published:** stays in the list as "Ya no está publicado en encaja" with only its kind, its district and
  the day it was saved — never the old price, address, photo, link or details — until removed.
- **Could not load:** if a source or home-code read fails, or a row fails validation, its homes show "No se pudo
  cargar" with a notice above the list and "Reintentar", never as gone.
- **Removing:** "Quitar" replaces the card with "Quitaste <title>." and "Deshacer".
- **Getting there:** "Guardados" after "Opciones" in the signed-in top bar and in the phone menu. Signed out, it is the
  outlined button beside "Ingresar".

### Alerts: built, `/alertas`, only when they are turned on

- **Matters most:** the new homes that meet every must-have, up to 5, in the shortlist's order and with the same
  photo. Only the first 50 homes on the page can have one; the rest show their tile. Before turning
  alerts on, what one costs, the most they can spend in a month and the balance. Once on, what they spent this month.
- **What stops them comes first:** no credits, the month's limit, or no must-have at all.
- **Homes that couldn't be read:** one error notice for the page, however many alerts include them. Homes for
  sale have their own, which also says nothing was charged.
- **Built (#180):** a search to buy gets alerts for homes for sale, on the sale cards with "Precio total". Before
  turning them on it says only homes for sale will arrive, with a link to change the search. Switching to
  buying stops rental alerts; earlier ones stay.
- **Getting there:** "Alertas" in the top bar or the phone menu, and a row on `/cuenta` with the latest alert's
  date.
- **Leave out:** new homes with something to confirm (one already sent stays), the choice of channel or time, a
  count of unread alerts. Earlier alerts and homes after the fifth open on request.
- **Built (#90):** alerts include rooms from extracto for room or either searches, and never send a room for a
  whole-home search. A room that only lacks maintenance gets no alert while budget is a must-have.

### Terms and complaints book: built as drafts, `/terminos` and `/reclamos`, linked in the footer once there is a seller

- **Matters most:** who sells, what a credit pays for, and one button to send a complaint. What a credit pays for uses the same sentence as `/creditos`.
- **Leave out:** legal text nobody reviewed, a form that stores identity documents.

### Connect an assistant: built, `/conectar`, only when assistant access is on

- **Matters most:** adding encaja to Claude or ChatGPT, with what it costs said first. Claude takes one button.
  ChatGPT takes the address, one button and steps that open on request.
- **Public:** signed out, it says the limit a new connection starts with and that an account is needed. Signed
  in, it shows the person's daily limit and a link to change it.
- **On a phone:** one line says to set up ChatGPT from a computer.
- **Getting there:** "Conectar IA" in the phone menu once signed in, on `/cuenta` and in the footer.
- **Leave out:** other assistants, a key to copy, what was asked from the assistant.
- **Built (#90):** the assistant ranks rooms too, names each room's kind, lists room facts (missing as
  "no indicado"), never presents a room as a whole home, and presents tenant conditions as the advertiser's.

### Account: built, `/cuenta`

- **Matters most:** the credit balance, with the way to buy more, and getting to your alerts, listings and
  comparisons.
- **Deleting your account** and data is always in view at the end of the page, with a clear confirmation.
- **Signed out:** one sentence and "Ingresar", and you stay on the page after signing in. The same on alerts,
  buying credits and a purchase. When accounts are off, only a sentence saying so.
- **AI assistant** (only when it is turned on): the "Tus asistentes de IA" section lists each connected assistant with
  its self-declared name (as plain text) beside its client host, when it was last used, and "Desconectar". Disconnected
  rows stay with "Permitir de nuevo". With none connected, it shows one sentence and one link to `/conectar`, with no
  empty list. The shared daily spending limit is always shown here, with what a credit pays in assistant lists and that
  seeing paid ones is free; with two or more assistants its label notes it applies to all of them together. There is no
  key to copy.
- **Leave out:** setup guides for each assistant (they are on `/conectar`), a list of what it asked for, a profile, statistics, settings nobody asked for.

### Page not found and page failed: built (#225), any address

- **Matters most:** the person knows what happened and has one way on.
- **Not found:** "No encontramos esta página", "El enlace está mal escrito o la página ya no existe." and "Ir al
  inicio". It says the same for someone else's record, so it never reveals that the record exists.
- **Failed:** "Algo falló", "No pudimos mostrar esta página." and "Reintentar".
- **Leave out:** error codes, drawings, a search box, a list of links.

## Rules

1. **Phone first.** Design at 390x844, then check desktop. With usual content, a screen is at most two phone
   screens long. A list of homes, an answer in the chat and the needs form may be longer: each home has a wide
   photo or tile, and the answer shows the reasons of each home.
2. **Whatever needs the person comes first:** a question, an error or a fact to confirm, visible without
   scrolling.
3. **One main action** per screen. Others look secondary.
4. **Each fact appears once** per screen. No summary of what is already visible. In the chat, the sentence that says
   why a home is in its place may repeat a fact below it.
5. **Short, plain Spanish.** A label or one sentence, no paragraphs. If a screen needs instructions, simplify
   the screen.
6. **Details stay hidden until asked for,** except a broken or unconfirmed must-have, a missing fact that
   affects the result, a cost, and, in the chat, why each home fits.
7. **Adding means removing.** An interface story says what it replaces or removes, or that it is a new screen.
