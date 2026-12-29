# AgentFlow AI

A professional international real estate marketing website with selectable language and currency display.

## Structure

- `index.html` - Page structure and content
- `styles.css` - Visual system and responsive layout
- `script.js` - Package selection and inquiry submission
- `demos/` - Live package demonstrations for Starter, Growth, and Authority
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

## Direct inquiry email

New inquiries are saved to Neon, then emailed directly through the configured Gmail account to the AgentFlow client's inbox. The notification sets the customer's email as `Reply-To`, so the agent can reply from Gmail. The customer also receives an automatic acknowledgment thanking them, confirming the package they asked about, and asking whether they would like a free sample. The customer's acknowledgment email sets the agent inbox as `Reply-To`, so their reply arrives directly to the agent. No Resend or Make scenario is needed.

Configure these values in Vercel's Production environment settings (or `.env` for local development):

- `GMAIL_USER`: the dedicated Gmail mailbox used to send messages.
- `GMAIL_APP_PASSWORD`: a Google App Password for that mailbox, not its regular password.
- `AGENT_NOTIFICATION_EMAIL`: optional separate inbox for inquiry notifications; defaults to `GMAIL_USER`.
- `GMAIL_FROM_EMAIL`: optional sender alias allowed by the Gmail account; defaults to `GMAIL_USER`.

For each agent deployment, set `AGENT_NOTIFICATION_EMAIL` to a separate inbox only when needed. Enable 2-Step Verification on the Google account, then create an App Password under Google Account → Security → App passwords. Google may disable App Passwords for some Workspace/security configurations; if it is unavailable, use OAuth-based Gmail API access instead. The automatic message is a fixed acknowledgment, not a generated AI response. It only responds to the submitted inquiry; retain the site's explicit consent checkbox.


## Deploy with Vercel

Install the Vercel CLI and deploy:

```bash
npm install --save-dev vercel
npx vercel login
npx vercel
npx vercel --prod
```

In Vercel Project Settings, add `DATABASE_URL`, `ADMIN_KEY`, `BLOB_READ_WRITE_TOKEN`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GMAIL_FROM_EMAIL`, `AGENT_NOTIFICATION_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and a high-entropy `CRON_SECRET` as environment variables for the environments you use.

The build copies the homepage, `demos/`, `start-project/`, and `admin/` into `public/`. The private client intake is at `/start-project/?token=...`; the protected operations dashboard is `/admin/projects.html`. Create a **private** Vercel Blob store for project uploads. Inquiries use `/api/inquiries`, and CSV export uses:

Each project card in the admin dashboard has **Download project bundle**. It creates a private ZIP containing the project brief, production checklist, and uploaded files. The endpoint requires the same `ADMIN_KEY` authentication as the dashboard.

Project submissions queue Telegram and email notifications in Neon as part of the project transaction. Vercel runs `/api/project-notifications` every five minutes; failed deliveries retry with exponential backoff up to five attempts. Set `CRON_SECRET` so the worker accepts Vercel's scheduled requests. The project submission succeeds independently of notification delivery.

Client intake authentication uses a high-entropy, one-time bearer link. Neon stores only its token hash; each link expires and cannot be reused after a successful submission. Send the link privately to its intended client.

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
