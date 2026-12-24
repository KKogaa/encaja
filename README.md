# encaja

Find the rental that fits you. encaja compares rental listings in Lima with what you need and explains
each match. It starts with Jesús María, Lince, Miraflores and San Isidro.

The project is at an early stage: this version is the technical base, without the product features.

## Run it

You need Node.js 26, pnpm 9 and Docker.

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:deploy
pnpm dev
```

Open http://localhost:3000. No accounts or keys are needed.

## Test it

```bash
pnpm test
```

The tests are unit tests and need no database.

`pnpm eval` reports match quality on 30 invented requests and fails below the targets of
[ADR 0006](docs/adr/0006-evaluation.md). It needs `pnpm db:up`, `pnpm db:deploy` and no key. The saved AI answers it
replays are hand-written placeholders until someone records real ones, so it doesn't measure the model
yet. CI doesn't run it. Today it fails on homes that break a balcony, parking, pets or furnished
must-have, because the app doesn't read those from a listing.

## Documentation

- [Technical decisions](docs/adr)
- [Screens](docs/design.md)
- [Design system](docs/design-system.md)
- [Deploy](docs/deploy.md)
- [Guide for coding agents](AGENTS.md)

## Security

Report a vulnerability privately from the repository's **Security** tab, not in an issue.

## License

[AGPL-3.0](LICENSE). If you run a modified version for others, you must offer them its source code.
