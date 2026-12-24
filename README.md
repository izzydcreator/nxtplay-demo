# NxtPlay — Unlimited Entertainment

A responsive, dark-cinema movie discovery demo. It includes a featured title, horizontal title rails, title search, genre filtering, movie detail dialogs, a browser-persisted My List, and a download panel with a safe provider adapter.

## Run locally

Open `index.html` in a browser. No build step or package install is required. The optional `/api/download-links` serverless endpoint runs on Vercel; it is not required for the browse interface.

## What's real and what's demo data

- `assets/movie.png` is the logo retrieved from the connected Google Drive account and is used for the site mark and favicon.
- The 16 catalogue entries and all film metadata are invented sample content.
- Poster and backdrop artwork uses remote Unsplash image URLs and loads lazily in the catalogue.
- The Stream action opens a preview shell. No copyrighted film files or unlicensed playback streams are bundled.
- Download quality cards stay inactive unless a supported, licensed provider endpoint is connected.

## Thenkiri integration status

The public Thenkiri pages and its own download guide were checked for this demo. The guide describes selecting a movie's download button, following a redirect to an external file host, then creating a download link. It does not document a public REST endpoint, request schema, or API-key process. This project therefore does **not** invent an endpoint or call an unrelated third-party API.

The frontend's single `fetchDownloadLinks(movieId)` function calls `/api/download-links`. The optional Vercel function at `api/download-links.js` is a server-side adapter and expects the provider to supply an approved API contract. When that contract is available, configure these Vercel **Production** (and Preview if needed) environment variables:

- `THENKIRI_API_BASE_URL` — the official API base URL supplied by Thenkiri.
- `THENKIRI_API_DOWNLOAD_PATH` — the official download-resolution path. The adapter currently passes `movieId` as a query parameter; adjust the server-side adapter if the provider requires a page URL or another identifier.
- `THENKIRI_API_KEY` — optional secret, only if Thenkiri requires it. Keep this value in Vercel's server-side environment; never add it to `app.js` or a public repository.

Expected adapter response: JSON `{ "links": [{ "quality": "1080p", "size": "1.8 GB", "url": "https://..." }] }`. Only HTTP(S) download URLs are returned to the browser. Add a mapping from these demo movie IDs to provider page URLs when replacing the invented catalogue with real, licensed catalogue entries. Redeploy after adding the variables.

**The exact go-live dependency:** obtain the official endpoint, identifier format, response schema, and authentication requirements from Thenkiri. None of those API details were documented in the public guidance available for this build.

## Deploy on Vercel

Connect the GitHub repository and use the `Other` framework preset, repository root `/`, and no build command. Vercel serves `index.html`, `styles.css`, `app.js`, and `assets/movie.png` as static assets; `api/download-links.js` is an optional serverless function.

## Important

This is a frontend demonstration, not a licensed movie distribution service. Replace sample titles, images, stream sources, and download links only with content you own or are authorised to distribute.
