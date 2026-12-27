# AgentFlow AI

A professional international real estate marketing website with selectable language and currency display.

## Structure

- `index.html` - Page structure and content
- `styles.css` - Visual system and responsive layout
- `script.js` - Package selection and inquiry submission
- `server.js` - Local static server and Vercel-compatible HTTP entry point
- `data/` - Reserved local project data directory; inquiries are stored online in Neon

## Run locally

1. Copy the hidden environment template:

```bash
cp .env.example .env
```

2. Fill in `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `ADMIN_KEY` in `.env`.
3. Start the project:

```bash
npm start
```

Open `http://localhost:3000`.

## Neon online database

1. Create a project and database at Neon.
2. Copy the connection string for the `DATABASE_URL` environment variable.
3. Start the server with the environment variables below.

```bash
DATABASE_URL='postgresql://user:password@host/database?sslmode=require' \
TELEGRAM_BOT_TOKEN='your-bot-token' \
TELEGRAM_CHAT_ID='your-chat-id' \
ADMIN_KEY='your-admin-key' \
npm start
```

The server creates an `inquiries` table automatically. Without `DATABASE_URL`, submissions are rejected with HTTP 503 so client data is never silently lost locally.

## International settings

The visitor can select English, French, Spanish or Portuguese and USD, CAD, EUR, GBP or AUD display currency. Currency conversions are approximate display rates; confirm final exchange and tax treatment in a written proposal.

## Export inquiries

Set `ADMIN_KEY` in `.env`, for example:

```text
ADMIN_KEY=your-long-random-key
```

Download saved inquiries with:

```text
http://localhost:3000/api/inquiries/export.csv?key=your-long-random-key
```

Keep the key and `data/` directory private.

## Deploy with Vercel

Install the Vercel CLI and deploy:

```bash
npm install --save-dev vercel
npx vercel login
npx vercel
npx vercel --prod
```

In Vercel Project Settings, add `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `ADMIN_KEY` as environment variables for Production, Preview, and Development.

The static page is served from `index.html`. Inquiries use `/api/inquiries`, and CSV export uses:

```text
https://YOUR-DOMAIN/api/inquiries/export.csv?key=YOUR_ADMIN_KEY
```

## Telegram notifications

Create a bot with Telegram's `@BotFather`, start a conversation with the bot, then obtain the chat ID by visiting `https://api.telegram.org/botYOUR_TOKEN/getUpdates`.

Start the server with the credentials in environment variables:

```bash
TELEGRAM_BOT_TOKEN='your-bot-token' \
TELEGRAM_CHAT_ID='your-chat-id' \
ADMIN_KEY='your-admin-key' \
npm start
```

Never commit bot tokens or chat IDs. The API stores each inquiry locally first and returns a Telegram delivery status separately.
