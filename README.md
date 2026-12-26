# ننجحوا كاملين Content API

A small Node.js API for the website's articles/ideas, news, and opportunities.
Public content access is read-only; updates use the password-protected
dashboard. It starts with the website's existing content in `content.json`.

## Run locally

```sh
npm install
npm start
```

The API listens on `http://localhost:3000`.

## Endpoints

- `GET /api/health` — service health check.
- `GET /api/content` — all sections as `{ "articles": [], "news": [], "chances": [] }`.
- `GET /api/content/articles` — all articles and ideas.
- `GET /api/content/news` — all news.
- `GET /api/content/chances` — all opportunities.
- `GET /api/content/:section/:id` — one content item.

## Dashboard

Open `/admin` on the running service to add or delete content. Set the
`ADMIN_PASSWORD` environment variable to a strong password of at least 16
characters before using it. The dashboard sends the password only with
protected admin requests and does not save it in browser storage. Without a
valid password, the write and admin-list endpoints are disabled.

The public content API remains read-only. New entries need a unique lowercase
ID using letters, numbers, and hyphens. The dashboard supports a title,
summary, optional label, optional full text, and optional external link.
Full text is shown on a generated article page when no external link is given.

Each item needs a unique `id`, `title`, and `summary`. Optional fields include
`label`, `date`, `dateLabel`, `image`, `imageAlt`, `link`, `linkLabel`,
`articleUrl`, `officialLink`, `officialLinkLabel`, and `sections`. An item with
`sections` opens on the website's generated article page when it has no
`articleUrl` or external `link`. Each section can include `title`, `text`, and
`bullets`.

## Deploy to Render

1. Push the contents of this folder to a GitHub repository.
2. In Render, create a **Web Service** for that repository.
3. Choose **Node** as the runtime and use `npm install` for the build command
   and `npm start` for the start command.
4. Use `/api/health` as the health check path.
5. Add `ADMIN_PASSWORD` in Render's environment settings; use a strong
   password of at least 16 characters.
6. To keep dashboard edits after restarts and redeploys, attach a persistent
   disk if your Render plan supports it, mount it at `/var/data`, and set
   `CONTENT_FILE` to `/var/data/content.json`. The server copies the starter
   `content.json` to that location the first time it starts. Without persistent
   storage, edits to the server's local file can be lost when Render replaces
   the service.
7. Once deployed, copy the service URL (for example,
   `https://your-service.onrender.com`).
8. In the website, set `window.COMMUNITY_API_URL` near the top of
   `js/community-content.js` to that URL and publish the updated website.

When the API URL is empty, unavailable, or returns an invalid response, the
website automatically uses its existing built-in content. The API allows
public cross-origin GET requests so it can be called from a separately hosted
website.

## Tests

```sh
npm test
```
