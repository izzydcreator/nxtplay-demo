# NxtPlay — Unlimited Entertainment

NxtPlay is a responsive movie-discovery demo. Its catalogue, posters, backdrops, release dates, ratings, genres, synopses and cast details are retrieved from The Movie Database (TMDB).

## TMDB integration

- The browser calls the same-origin `/api/tmdb` Vercel function.
- The serverless function proxies an allow-listed subset of TMDB v3 endpoints.
- The TMDB Read Access Token is stored as the Vercel sensitive environment variable `TMDB_API_READ_ACCESS_TOKEN`.
- The token is never included in browser JavaScript or committed to this repository.
- The proxy caches catalogue and detail responses at the Vercel edge.
- The initial catalogue uses weekly trending movies, now-playing movies in Nigeria, and top-rated movies.
- Search uses TMDB's movie search endpoint. Movie details include credits and trailer metadata.

## Setup

Add `TMDB_API_READ_ACCESS_TOKEN` in Vercel Project Settings → Environment Variables. Use the sensitive type and Production/Preview targets, then redeploy.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Movie and television data and images are provided by TMDB. The TMDB logo and attribution appear in the website footer. See [TMDB's API FAQ](https://developer.themoviedb.org/docs/faq) and [authentication documentation](https://developer.themoviedb.org/docs/authentication-application).

## Download integration

External download providers are not connected in this update. The details page reserves the download action for a later integration with authorised sources. NxtPlay does not host movie files.

## Local preview

Serve this folder from a local web server with a compatible serverless-function runtime to exercise `/api/tmdb`; the frontend is not intended to call TMDB directly with a secret token.
