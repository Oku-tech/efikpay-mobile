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
| `PARTNER_WEBHOOK_SECRET` | Yes | HMAC secret for local sandbox settlement notifications |
| `SQUAD_BASE_URL` | For live/test Squad | `https://api-d.squadco.com` (live) or `https://sandbox-api-d.squadco.com` (sandbox) |
| `SQUAD_SECRET_KEY` | For live/test Squad | Squad secret key (`sk_...` live or `sandbox_sk_...` test) |
| `SQUAD_MERCHANT_ID` | For payouts | Squad Merchant ID used to prefix bank transfer references |
| `SQUAD_BENEFICIARY_ACCOUNT` | For virtual accounts | 10-digit GTBank corporate settlement account number |
| `PORT` | No | HTTP port; defaults to `4000` |

Build and run:

```sh
npm run build
npm run prisma:migrate:deploy
npm start
```

The health endpoint is available at `/health` and reports the active `paymentRail`
mode (`live`, `squad_sandbox`, `sandbox`, or `not_configured`).

### Live Squad (GTCO) Wallet, Transfers, Bills & Betting

When `SQUAD_SECRET_KEY`, `SQUAD_MERCHANT_ID`, and `SQUAD_BENEFICIARY_ACCOUNT` are
configured, the API automatically enables:

- **Receive funds**: BVN-verified dedicated GTBank virtual accounts via
  `POST /api/wallet/virtual-account` and HMAC-SHA512 verified v2/v3 webhooks at
  `POST /api/webhooks/squad`. Configure that URL in your Squad dashboard under
  **Settings → API & Webhooks**.
- **Send funds out**: NIP bank list, recipient account lookup, daily tier-limited
  transfers with automatic reversal on definitive failure, and status requery for
  pending transfers (`POST /api/wallet/transactions/:id/requery`).
- **All bills & betting**: Airtime, live Data bundles, Electricity (prepaid &
  postpaid meter lookup with prepaid token receipt), Cable TV (smartcard lookup
  and live bouquets), and Betting wallet funding (BetKing account lookup and
  instant deposit).

Over-limit or partner-frozen real inflows are never discarded: they are recorded
with status `HELD` in `Wallet.heldBalanceKobo` for compliance review.

Without Squad keys, local development runs in `sandbox` mode and production stays
fail-closed (`not_configured`, returning HTTP `503` on money-movement routes)
while keeping account login and persisted wallet views accessible.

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