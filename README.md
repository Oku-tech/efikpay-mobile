# EFIKPAY

EFIKPAY is a wallet app built with Expo/React Native, backed by an Express,
TypeScript, and Prisma API. The mobile app can be run on iOS/Android or exported
as a web app.

## Repository map

```text
.
├── efikpay-api/       Express API, Prisma schema, and API routes
├── efikpay-mobile/    Expo app, screens, navigation, and API client
└── render.yaml        Render Blueprint for the API and web app
```

## Run locally

Requirements: Node.js and npm. The API also requires a PostgreSQL database.

### API

```sh
cd efikpay-api
npm ci
```

Copy `.env.example` to `.env` and replace both secret placeholders with random
values of at least 32 characters before starting the API:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection URL used by Prisma |
| `JWT_SECRET` | Yes | Secret used to sign authentication tokens |
| `PARTNER_WEBHOOK_SECRET` | Yes | HMAC secret for settlement notifications |
| `PORT` | No | HTTP port; defaults to `4000` |

Build and run:

```sh
npm run build
npm run prisma:migrate:deploy
npm start
```

The health endpoint is available at `/health`.

The payment partner in this repository is a development-only simulator. In
production, registration creates a zero-balance wallet without a virtual bank
account. Account lookups, transfers, bill payments, and KYC remain unavailable
until implementations for licensed payment and identity partners are
configured. The API does not create demo balances or report simulated
transactions as real.

### Expo app

```sh
cd efikpay-mobile
npm ci
npm run dev
```

To export the web app:

```sh
npm run build:web
```

Set `EXPO_PUBLIC_API_URL` to the API base URL ending in `/api` when using an API
other than the default configured in the app.

## Deploy to Render

The root `render.yaml` defines two Render services: a Node API and a static Expo
web app. In Render, create a **Blueprint Instance** from this repository and
select `render.yaml`. Provide a PostgreSQL connection string for `DATABASE_URL`
when prompted. Render generates `JWT_SECRET` and `PARTNER_WEBHOOK_SECRET`; the
API deployment applies checked-in Prisma migrations before serving traffic.
If `DATABASE_URL` points to an existing database that has tables but no Prisma
migration history, baseline that database against its actual schema before
deploying; do not apply the initial migration blindly to populated tables.

The web service is configured to call
`https://efikpay-api.onrender.com/api`; update `EXPO_PUBLIC_API_URL` in
`render.yaml` if the API service uses a different Render hostname. The static
service rewrites app routes to `index.html` so direct navigation does not return
a 404. This deployment is not a live-money production service until licensed
partner integrations and credentials are supplied.