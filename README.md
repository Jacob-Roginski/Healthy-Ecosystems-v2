# Healthy Ecosystems v2

This app now includes a lightweight local proxy to stabilize API calls used by the home-page live scoring flow.

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Start the app and proxy server:

```bash
npm start
```

3. Open:

```text
http://localhost:3000
```

## Proxy Endpoints

- `GET /api/off-search`
- `GET /api/off-product/:code`
- `GET /api/ewg/:upc`
- `GET /api/store-signal?store=<name>`

The frontend uses these proxy routes first, then falls back to direct public APIs if needed.