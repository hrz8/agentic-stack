# website

The TWAI marketing / landing-page site. Astro 6, Tailwind v4, deployed to S3 + CloudFront via CDK.

## Local dev

```sh
nvm use 24
npm install
npm run dev    # http://localhost:4321
```

## Commands

| Command             | Action                                                   |
| :------------------ | :------------------------------------------------------- |
| `npm run dev`       | Astro dev server at `localhost:4321`                     |
| `npm run build`     | Build the static site to `./dist/`                       |
| `npm run preview`   | Preview the built site locally                           |
| `npm run lint`      | ESLint over the source tree                              |
| `npm run typecheck` | `astro check` (TS + .astro)                              |
| `npm test`          | Vitest unit tests                                        |
| `npm run lighthouse -- <url>` | Run Lighthouse against a deployed URL; writes `lighthouse-baseline.json` |

## Deploy

```sh
# from the repo root
( cd infra && npx cdk deploy Dev/TwaiStack )
./scripts/deploy-website.sh Dev
```

The build artefacts in `website/dist/` are synced to the S3 bucket created by `WebsiteDistribution` and CloudFront is invalidated. Custom domain is deferred until brand lands; the live URL is `https://<distribution>.cloudfront.net`.

## Lighthouse baseline

After the first deploy, run:

```sh
npm run lighthouse -- https://<distribution>.cloudfront.net
```

Commit the resulting `lighthouse-baseline.json` as a reference snapshot. Re-run before each content slice ships to spot regressions early.
