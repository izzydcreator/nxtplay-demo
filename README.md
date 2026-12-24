# NxtPlay — Unlimited Entertainment

NxtPlay is a responsive movie-discovery demo powered by The Movie Database (TMDB). It retrieves titles, posters, backdrops, release dates, ratings, genres, synopses, cast details and available trailer metadata.

## Current static-site integration

The deployed static frontend calls TMDB v3 directly using the v3 `api_key` query parameter. This key is a public client credential and is visible to visitors in browser requests and the JavaScript bundle. The private TMDB Read Access Token is not exposed in the frontend. TMDB's official documentation describes both v3 API-key and Bearer-token authentication: https://developer.themoviedb.org/docs/authentication-application.

The homepage shows weekly trending movies, now-playing titles in Nigeria, and top-rated movies. Search uses TMDB's movie-search endpoint. Details include credits and trailer metadata where available. Artwork uses TMDB image paths.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Movie data and images are provided by TMDB. TMDB attribution appears in the footer. See https://developer.themoviedb.org/docs/faq.

## Future server-side deployment

`api/tmdb.js` contains a credential-protected server proxy that uses the Vercel environment variable `TMDB_API_READ_ACCESS_TOKEN`. The current direct-file Vercel deployment path is serving static assets only; enable the Vercel Git integration/build pipeline before switching the frontend to this server route.

## Downloads

External download providers are not connected in this update. NxtPlay does not host movie files.
