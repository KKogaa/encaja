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

## Documentation

- [Technical decisions](docs/adr)
- [Screens](docs/design.md)
- [Deploy](docs/deploy.md)
- [Guide for coding agents](AGENTS.md)

## Security

Report a vulnerability privately from the repository's **Security** tab, not in an issue.

## License

[AGPL-3.0](LICENSE). If you run a modified version for others, you must offer them its source code.
