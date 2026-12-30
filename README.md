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

Set these environment variables before starting the API:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection URL used by Prisma |
| `JWT_SECRET` | Yes | Secret used to sign authentication tokens |
| `PARTNER_WEBHOOK_SECRET` | For partner webhooks | HMAC secret for settlement notifications |
| `PORT` | No | HTTP port; defaults to `4000` |

Build and run:

```sh
npm run build
npm start
```

The health endpoint is available at `/health`.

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
when prompted. Render generates `JWT_SECRET` and `PARTNER_WEBHOOK_SECRET`.

The web service is configured to call
`https://efikpay-api.onrender.com/api`; update `EXPO_PUBLIC_API_URL` in
`render.yaml` if the API service uses a different Render hostname. The static
service rewrites app routes to `index.html` so direct navigation does not return
a 404.