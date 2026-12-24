// Optional Vercel serverless adapter for a future official Thenkiri integration.
// No provider endpoint or authentication scheme was publicly documented in the source checked for this demo.
// Configure these as Vercel environment variables after obtaining an approved API contract:
// THENKIRI_API_BASE_URL, THENKIRI_API_DOWNLOAD_PATH, THENKIRI_API_KEY (only if the provider requires it).
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method not allowed', links: [] });
  const movieId = String(req.query.movieId || '').trim();
  if (!movieId) return res.status(400).json({ message: 'movieId is required', links: [] });

  const base = process.env.THENKIRI_API_BASE_URL;
  const path = process.env.THENKIRI_API_DOWNLOAD_PATH;
  if (!base || !path) {
    return res.status(503).json({ message: 'ThenKiri API is not configured. Add an official API base URL and download path in Vercel environment variables.', links: [] });
  }

  try {
    const endpoint = new URL(path, base);
    endpoint.searchParams.set('movieId', movieId);
    const headers = { Accept: 'application/json' };
    if (process.env.THENKIRI_API_KEY) headers.Authorization = `Bearer ${process.env.THENKIRI_API_KEY}`;
    const upstream = await fetch(endpoint.toString(), { headers, signal: AbortSignal.timeout(12000) });
    const payload = await upstream.json();
    if (!upstream.ok) return res.status(502).json({ message: 'The provider did not return download data.', links: [] });
    const links = Array.isArray(payload.links) ? payload.links.filter(item => item && typeof item.url === 'string' && /^https?:\/\//i.test(item.url)).map(item => ({ quality: String(item.quality || 'Download'), size: String(item.size || 'Unknown size'), url: item.url })) : [];
    return res.status(200).json({ links });
  } catch (error) {
    return res.status(502).json({ message: 'Unable to reach the configured download provider.', links: [] });
  }
}
