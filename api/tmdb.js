// Server-side TMDB proxy. The bearer token must remain in Vercel environment variables.
const ALLOWED_STATIC_PATHS = new Set([
  'trending/movie/day',
  'trending/movie/week',
  'movie/now_playing',
  'movie/popular',
  'movie/top_rated',
  'movie/upcoming',
  'search/movie'
]);

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const token = process.env.TMDB_API_READ_ACCESS_TOKEN;
  if (!token) {
    return res.status(503).json({ message: 'TMDB is not configured on the server.' });
  }

  const rawPath = Array.isArray(req.query.path) ? req.query.path[0] : req.query.path;
  const path = String(rawPath || '').replace(/^\/+|\/+$/g, '');
  const isMovieDetails = /^movie\/\d{1,12}$/.test(path);
  if (!ALLOWED_STATIC_PATHS.has(path) && !isMovieDetails) {
    return res.status(400).json({ message: 'This TMDB endpoint is not available through NxtPlay.' });
  }

  const params = new URLSearchParams({ language: 'en-US' });
  const pageValue = Number.parseInt(String(req.query.page || '1'), 10);
  params.set('page', String(Number.isFinite(pageValue) ? Math.min(500, Math.max(1, pageValue)) : 1));

  if (path === 'search/movie') {
    const query = String(req.query.query || '').trim().slice(0, 120);
    if (query.length < 2) return res.status(400).json({ message: 'Enter at least two characters to search.' });
    params.set('query', query);
    params.set('include_adult', 'false');
  }

  if (path === 'movie/now_playing' || path === 'movie/upcoming') {
    const region = String(req.query.region || 'NG').toUpperCase();
    if (/^[A-Z]{2}$/.test(region)) params.set('region', region);
  }

  if (isMovieDetails) params.set('append_to_response', 'credits,videos');

  const cacheSeconds = path === 'search/movie' ? 120 : isMovieDetails ? 3600 : 900;
  res.setHeader('Cache-Control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);

  try {
    const endpoint = new URL(`https://api.themoviedb.org/3/${path}`);
    endpoint.search = params.toString();
    const upstream = await fetch(endpoint.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      },
      signal: AbortSignal.timeout(12000)
    });
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const status = upstream.status === 404 ? 404 : 502;
      return res.status(status).json({ message: 'TMDB could not complete this request.' });
    }
    return res.status(200).json(payload);
  } catch (error) {
    return res.status(502).json({ message: 'TMDB is temporarily unreachable.' });
  }
}
