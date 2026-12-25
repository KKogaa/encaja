# encaja

Find the rental that fits you. encaja compares rental listings in Lima with what you need and explains
each match. It starts with Jesús María, Lince, Miraflores and San Isidro.

The project is at an early stage: this version is the technical base, without the product features.

## Run it

You need Node.js 26 and pnpm 9.

```bash
pnpm install
pnpm db:deploy
pnpm dev
```

Open http://localhost:3000. The database is a file, `data/encaja.db`. No accounts or keys are needed. To try
sign-in, add your own [Clerk development keys](docs/deploy.md#clerk-on-your-own-machine).

## Test it

```bash
pnpm test
```

The tests are unit tests and need no database. `pnpm test:money` checks that credits stay right when two
processes write at once, on a temporary database file.

`pnpm eval` reports match quality on 30 invented requests and fails below the targets of
[ADR 0006](docs/adr/0006-evaluation.md). It needs `pnpm db:deploy` and no key. The saved AI answers it
replays are hand-written placeholders until someone records real ones, so it doesn't measure the model
yet. CI doesn't run it.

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
