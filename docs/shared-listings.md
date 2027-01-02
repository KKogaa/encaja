# Shared listings

Someone who owns listings, such as an agency, can share them as a CSV file. There are no agency accounts
and no upload page: the operator records the written permission, then imports the file with a command.
Decisions: [ADR 0009](adr/0009-shared-listings.md) and [ADR 0010](adr/0010-shared-listing-lifecycle.md).
A renter's shortlist ranks active shared listings together with their own, by the same rules, and labels
each with the source's name. The name, the facts and the link are sent to the renter's browser; the code is
part of the home's key, and the evidence and the dates stay on the server.

The command uses `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` from the shell, or else from `.env`. Without them it
uses the checkout's own file. For production, set both in the shell and don't save them in a file of this
repo. Keep the files you receive and the permissions outside the repo.

## 1. Record the permission

```bash
pnpm sources record demo-agency --name "Inmobiliaria Demo" \
  --evidence "Signed form in the operator's archive" --granted-on 2026-12-20
```

Add `--allow-photos`, `--allow-paid-use` or `--allow-assistant` only when the permission says so. Without
the flag the use is off. Renters see the name. A recorded permission isn't changed by running the command
again. If the permission has an end date, add `--expires-on 2027-12-31`.

## 2. Import the file

```bash
pnpm sources import demo-agency /path/to/file.csv
```

Comma-separated, UTF-8, with this first row. Only `codigo` is required; an empty cell means not stated.

```csv
codigo,enlace,alquiler,moneda,mantenimiento,moneda_mantenimiento,area_m2,dormitorios,distrito,balcon,estacionamiento,mascotas,amoblado,refrigeradora,lavadora,tipo,bano,servicios_incluidos,estadia_minima_meses,ocupantes_maximo,convivientes,para_quien
A-1,https://agencia.example/a-1,2500,PEN,incluido,,70.5,2,Lince,si,,no,,,,entero,,,,,,
A-2,,900,USD,300,PEN,,0,Jesús María,,,,,,,,,,,,,
A-3,,950,PEN,incluido,,12,,San Isidro,,,,si,,,cuarto_privado,compartido,todos,6,1,2,solo mujeres
```

- `codigo`: the owner's own code, unique in the file. Importing it again updates that listing. A listing the
  file leaves out stays as it was. A code that looks like a phone number (7 or more digits) is rejected.
- `enlace`: an `http` or `https` link to the listing. It is stored, never opened.
- Numbers have no thousands separator (`2500`, not `2,500` or `2.500`).
- `moneda` and `moneda_mantenimiento`: `PEN` or `USD`.
- `mantenimiento`: a number or `incluido`.
- `balcon`, `estacionamiento`, `mascotas`, `amoblado`, `refrigeradora` and `lavadora`: `si` or `no`. A file without these columns still works.
- For rooms and shared homes, all optional. A file without these columns still works:
  - `tipo`: `entero`, `cuarto_privado`, `cuarto_compartido` or `compartido` (shared, but the listing doesn't say
    what is rented). Except for `entero`, `dormitorios` is dropped: the home's bedrooms aren't the room's.
    `alquiler` and `area_m2` must be the room's own; leave `area_m2` empty if you only know the whole home's.
  - `bano`: `privado` or `compartido`.
  - `servicios_incluidos`: `todos`, `algunos` or `ninguno`.
  - `estadia_minima_meses` and `ocupantes_maximo`: a whole number, 1 or more. `convivientes`, how many people already live
    there: 0 or more. Never their names.
  - `para_quien`: `mujeres`, `solo mujeres`, `hombres`, `solo hombres`, `estudiantes`, `solo estudiantes` or
    `indistinto`. It is shown as the advertiser's condition.

Valid rows are loaded and each invalid row is listed with its number; the command then exits with code 1.
Other columns are ignored and named in the output. No photos are stored.

A file that can't be read or saved changes nothing. An invalid row leaves its listing as it was.

### Extracto's homes

They aren't imported: the app reads them from extracto's database ([ADR 0021](adr/0021-ranking-extracto-homes.md),
[setup](deploy.md#8-extractos-homes)). They show only while encaja has an active permission with the id
`extracto`:

```bash
pnpm sources record extracto --name "Avisos de extracto" \
  --evidence "Signed forms in the operator's archive" --granted-on 2026-12-20
```

That one record covers every site, so add `--allow-paid-use` or `--allow-assistant` only when every site's owner
allows it. `withdraw` and `expire` work as below.

Photos are off. This turns them on or off for a source whose permission is still active, and changes nothing else:

```bash
pnpm sources photos extracto on
pnpm sources photos extracto off
```

Turn them on only when every site's owner allows photos. They also need `EXTRACTO_PHOTO_HOSTS`
([setup](deploy.md#8-extractos-homes)). After `on`, a photo that was asked for while photos were off can stay missing
for up to an hour. After `off`, `withdraw` or the end date, no new photo is served, but copies already kept can be seen
for up to 13 hours. If it is urgent, open the project's cache settings in Vercel and **Delete** (not "Invalidate") the tag `fotos`, or `foto-<code>` for one home. If adverts
of that home were joined, delete the tag of each of its codes.

New building projects need their own record, with the id `extracto-projects`; without it none is read. Its paid
and assistant uses are not used. Their photos have their own switch, which the homes' one doesn't change:

```bash
pnpm sources photos extracto-projects on
pnpm sources photos extracto-projects off
```

The rules above for turning photos on and off apply. To remove one project's cached photos, the tag is `foto-`
followed by the part after `/fotos/` in the photo's address.

`pnpm sources import extracto`, `pnpm sources import extracto-sales` and `pnpm sources import extracto-projects` are
refused. If you imported a CSV from extracto under another id, its homes would
show twice: hide them with `pnpm sources withdraw <id>`. Nothing is deleted.

## 3. End a permission

```bash
pnpm sources withdraw demo-agency
pnpm sources expire demo-agency 2027-12-31
```

`withdraw` hides all the source's listings at once. `expire` sets or changes the end date of a permission
that is still active: the listings show through that day, Lima time, and are hidden from the next one. The
date can't be in the past; to end a permission now, use `withdraw`.

The rows are kept, not deleted. A withdrawn or expired permission takes no import and can't be reactivated.
