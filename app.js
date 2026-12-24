/* NxtPlay — live catalogue powered by The Movie Database (TMDB).
   This static deployment uses the TMDB v3 API key. It is a public client credential
   and is visible in browser requests. Never put the private Read Access Token here.
   External download providers are intentionally not connected in this phase.
*/
const TMDB_API_KEY = 'db3f0bff171242c939167057882f6564';
const TMDB_API_BASE = 'https://api.themoviedb.org/3/';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/';
const imageFallback = 'https://placehold.co/600x900/171a27/c5f36b?text=NxtPlay';
const backdropFallback = 'https://placehold.co/1600x900/11131f/c5f36b?text=NxtPlay';
const genreList = [
  { id: 28, name: 'Action' }, { id: 12, name: 'Adventure' }, { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' }, { id: 80, name: 'Crime' }, { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' }, { id: 10751, name: 'Family' }, { id: 14, name: 'Fantasy' },
  { id: 36, name: 'History' }, { id: 27, name: 'Horror' }, { id: 10402, name: 'Music' },
  { id: 9648, name: 'Mystery' }, { id: 10749, name: 'Romance' }, { id: 878, name: 'Sci-Fi' },
  { id: 53, name: 'Thriller' }, { id: 10752, name: 'War' }, { id: 37, name: 'Western' }
];
const genreById = new Map(genreList.map(genre => [genre.id, genre.name]));
const genreIdByName = new Map(genreList.map(genre => [genre.name, genre.id]));
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let activeGenre = 'All titles';
let selectedMovie = null;
let heroMovie = null;
let heroIndex = 0;
let heroTimer = null;
let trailerPlayer = null;
let trailerIframe = null;
let trailerPlayerReady = false;
let youtubeApiLoading = false;
let youtubeApiReady = Boolean(window.YT && window.YT.Player);
let trailerLoadTimer = null;
const modalReturnFocus = new Map();
let catalogue = { trending: [], latest: [], topRated: [] };
let allMovies = [];
let searchResults = [];
let searchTimer = null;
let toastTimer = null;
let searchSequence = 0;
let showingWatchlist = false;
let watchlist = new Set();
try {
  watchlist = new Set(JSON.parse(localStorage.getItem('nxtplay-watchlist') || '[]').map(String));
} catch (error) {
  watchlist = new Set();
}

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}
function toast(message) {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2400);
}
function imageUrl(path, size = 'w500') {
  return path ? `${TMDB_IMAGE_BASE}${size}${path}` : imageFallback;
}
function backdropUrl(path) {
  return path ? `${TMDB_IMAGE_BASE}w1280${path}` : backdropFallback;
}
function formatYear(date) {
  return date && /^\d{4}/.test(date) ? date.slice(0, 4) : 'TBA';
}
function formatRuntime(minutes) {
  if (!Number.isFinite(Number(minutes)) || Number(minutes) <= 0) return 'Not listed';
  const value = Number(minutes);
  const hours = Math.floor(value / 60);
  const remainder = value % 60;
  return hours ? `${hours}h ${String(remainder).padStart(2, '0')}m` : `${remainder}m`;
}
function normaliseMovie(movie, category = 'movie') {
  const ids = movie.genre_ids || (movie.genres || []).map(genre => genre.id);
  const genres = [...new Set((ids || []).map(id => genreById.get(Number(id))).filter(Boolean))];
  const date = movie.release_date || movie.first_air_date || '';
  return {
    id: String(movie.id),
    tmdbId: Number(movie.id),
    title: movie.title || movie.original_title || 'Untitled movie',
    year: formatYear(date),
    releaseDate: date,
    rating: Number(movie.vote_average) > 0 ? Number(movie.vote_average).toFixed(1) : 'NR',
    voteCount: Number(movie.vote_count || 0),
    genres,
    genreIds: (ids || []).map(Number),
    genre: genres[0] || 'Movie',
    runtime: formatRuntime(movie.runtime),
    category,
    synopsis: movie.overview || 'No synopsis is available for this title yet.',
    poster: imageUrl(movie.poster_path),
    backdrop: backdropUrl(movie.backdrop_path),
    cast: 'Cast details not loaded',
    tmdbUrl: `https://www.themoviedb.org/movie/${encodeURIComponent(movie.id)}`
  };
}
const movieMap = new Map();
function rememberMovies(items) {
  const map = new Map(allMovies.map(movie => [movie.id, movie]));
  items.forEach(movie => map.set(movie.id, movie));
  allMovies = [...map.values()];
  allMovies.forEach(movie => movieMap.set(movie.id, movie));
}
function cardMarkup(movie) {
  const isSaved = watchlist.has(movie.id);
  return `<article class="movie-card is-loading" tabindex="0" role="button" data-movie="${escapeHTML(movie.id)}" aria-label="View ${escapeHTML(movie.title)}">
    <div class="poster-wrap">
      <img class="poster-image" src="${escapeHTML(movie.poster)}" alt="Poster artwork for ${escapeHTML(movie.title)}" loading="lazy"
        onload="this.closest('.movie-card').classList.remove('is-loading')"
        onerror="this.onerror=null;this.src='${imageFallback}';this.closest('.movie-card').classList.remove('is-loading')" />
      <div class="card-topline"><span class="card-badge ${isSaved ? 'lime' : ''}">${isSaved ? 'MY LIST' : escapeHTML(movie.year)}</span></div>
      <span class="card-play"><i class="fa-solid fa-play" aria-hidden="true"></i></span>
      <span class="card-rating">${movie.rating === 'NR' ? 'NEW' : `★ ${escapeHTML(movie.rating)}`}</span>
    </div>
    <div class="card-copy"><h4 class="card-title">${escapeHTML(movie.title)}</h4>
      <div class="card-sub"><span>${escapeHTML(movie.year)}</span><span>${escapeHTML(movie.genre)}</span></div>
    </div>
  </article>`;
}
function renderTrack(trackId, movies) {
  const track = document.getElementById(trackId);
  track.innerHTML = movies.length
    ? movies.map(cardMarkup).join('')
    : '<div class="empty-state">No titles are available in this section right now.</div>';
}
function renderGenres() {
  $('#genre-filters').innerHTML = ['All titles', ...genreList.map(genre => genre.name)].map(name =>
    `<button class="genre-chip ${name === activeGenre ? 'active' : ''}" data-genre="${escapeHTML(name)}">${escapeHTML(name)}</button>`
  ).join('');
}
function setSearchMode(show) {
  $('#search-results').classList.toggle('hidden', !show);
  $('#trending-row').classList.toggle('hidden', show);
  $('#latest-row').classList.toggle('hidden', show);
  $('#originals').classList.toggle('hidden', show);
}
function renderSearchView(message = '') {
  const query = $('#search-input').value.trim();
  const filtering = query.length > 0 || activeGenre !== 'All titles' || showingWatchlist;
  setSearchMode(filtering);
  if (!filtering) return;
  let results = showingWatchlist
    ? allMovies.filter(movie => watchlist.has(movie.id))
    : query.length
      ? searchResults
      : allMovies.filter(movie => activeGenre === 'All titles' || movie.genreIds.includes(genreIdByName.get(activeGenre)));
  if (!showingWatchlist && activeGenre !== 'All titles') {
    results = results.filter(movie => movie.genreIds.includes(genreIdByName.get(activeGenre)));
  }
  $('#search-heading').textContent = showingWatchlist ? 'My list' : query ? `Results for “${query}”` : activeGenre;
  $('#search-subtitle').textContent = message || `${results.length} ${results.length === 1 ? 'movie' : 'movies'} found`;
  $('#search-grid').innerHTML = results.length
    ? results.map(cardMarkup).join('')
    : `<div class="empty-state">${showingWatchlist ? 'Your list is waiting. Save a movie to keep it close.' : 'No movies found. Try another search or genre.'}</div>`;
}
async function tmdb(path, params = {}) {
  const safePath = String(path).replace(/^\/+|\/+$/g, '');
  if (!/^(trending\/movie\/(day|week)|movie\/(now_playing|popular|top_rated|upcoming)|search\/movie|movie\/\d{1,12})$/.test(safePath)) {
    throw new Error('This TMDB endpoint is not available in NxtPlay.');
  }
  const url = new URL(safePath, TMDB_API_BASE);
  url.searchParams.set('api_key', TMDB_API_KEY);
  url.searchParams.set('language', 'en-US');
  if (safePath.startsWith('movie/') && /^movie\/\d+$/.test(safePath)) {
    url.searchParams.set('append_to_response', 'credits,videos');
  }
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).length) url.searchParams.set(key, String(value));
  });
  const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.status_message || 'TMDB could not complete this request.');
    error.status = response.status;
    throw error;
  }
  return payload;
}
function setHero(movie) {
  if (!movie) return;
  heroMovie = movie;
  const matchingIndex = catalogue.trending.findIndex(item => item.id === movie.id);
  if (matchingIndex >= 0) heroIndex = matchingIndex;
  if ($('#hero-current')) $('#hero-current').textContent = String(heroIndex + 1).padStart(2, '0');
  if ($('#hero-total')) $('#hero-total').textContent = String(Math.max(1, catalogue.trending.length)).padStart(2, '0');
  const progress = $('#hero-progress');
  if (progress) {
    progress.style.transition = 'none'; progress.style.width = '0%';
    requestAnimationFrame(() => { progress.style.transition = 'width 8s linear'; progress.style.width = '100%'; });
  }
  $('#hero-backdrop').style.backgroundImage = `url("${movie.backdrop}")`;
  $('#hero-title').textContent = movie.title;
  $('#hero-copy').textContent = movie.synopsis;
  $('.hero-kicker .pill').textContent = 'TRENDING ON TMDB';
  $('.hero-year').textContent = movie.year;
  $('.rating-chip').textContent = movie.rating === 'NR' ? '★ NR' : `★ ${movie.rating}`;
  $('.hero-runtime').textContent = 'FEATURED';
  $('.meta-genre').textContent = movie.genres.slice(0, 2).join(' / ').toUpperCase() || 'MOVIE';
}
function renderSkeletons() {
  const skeleton = Array.from({ length: 7 }, () => '<div class="movie-skeleton" aria-hidden="true"><span class="skeleton-poster"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div>').join('');
  ['trending-track', 'latest-track', 'originals-track'].forEach(id => { document.getElementById(id).innerHTML = skeleton; });
}
function showHeroAt(index) {
  if (!catalogue.trending.length) return;
  heroIndex = (index + catalogue.trending.length) % catalogue.trending.length;
  setHero(catalogue.trending[heroIndex]);
}
function startHeroRotation() {
  clearInterval(heroTimer);
  if (catalogue.trending.length > 1) heroTimer = setInterval(() => showHeroAt(heroIndex + 1), 8000);
}
async function loadCatalogue() {
  renderSkeletons();
  try {
    const [trendingData, latestData, topData] = await Promise.all([
      tmdb('trending/movie/week', { page: 1 }),
      tmdb('movie/now_playing', { page: 1, region: 'NG' }),
      tmdb('movie/top_rated', { page: 1 })
    ]);
    catalogue.trending = (trendingData.results || []).map(movie => normaliseMovie(movie, 'trending'));
    catalogue.latest = (latestData.results || []).map(movie => normaliseMovie(movie, 'latest'));
    catalogue.topRated = (topData.results || []).map(movie => normaliseMovie(movie, 'top-rated'));
    allMovies = [];
    rememberMovies([...catalogue.trending, ...catalogue.latest, ...catalogue.topRated]);
    renderTrack('trending-track', catalogue.trending.slice(0, 18));
    renderTrack('latest-track', catalogue.latest.slice(0, 18));
    renderTrack('originals-track', catalogue.topRated.slice(0, 18));
    setHero(catalogue.trending[0] || catalogue.latest[0] || catalogue.topRated[0]);
    startHeroRotation();
    renderGenres();
    updateWatchlist();
    renderSearchView();
  } catch (error) {
    console.error('NxtPlay catalogue error:', error);
    ['trending-track', 'latest-track', 'originals-track'].forEach(id => {
      document.getElementById(id).innerHTML = '<div class="error-state"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>The movie catalogue could not load. Check your connection and try again.</span><button class="retry-button" type="button" data-retry>Retry</button></div>';
    });
    $('#hero-copy').textContent = 'NxtPlay could not reach the movie catalogue. Please try again shortly.';
    toast(error.status === 503 ? 'TMDB is not configured on the server yet.' : 'Could not load movies from TMDB.');
  }
}
async function runSearch() {
  const query = $('#search-input').value.trim();
  showingWatchlist = false;
  if (query.length < 2) {
    searchSequence += 1;
    searchResults = [];
    renderSearchView();
    if (query.length === 1) $('#search-subtitle').textContent = 'Enter at least two characters to search TMDB.';
    return;
  }
  const sequence = ++searchSequence;
  renderSearchView('Searching TMDB…');
  try {
    const data = await tmdb('search/movie', { query, page: 1, include_adult: 'false' });
    if (sequence !== searchSequence) return;
    searchResults = (data.results || []).map(movie => normaliseMovie(movie, 'search'));
    rememberMovies(searchResults);
    renderSearchView();
  } catch (error) {
    if (sequence !== searchSequence) return;
    searchResults = [];
    renderSearchView('Search is temporarily unavailable. Please try again.');
  }
}
function openModal(id) {
  const element = document.getElementById(id);
  if (!element) return;
  modalReturnFocus.set(id, document.activeElement);
  element.classList.add('open');
  element.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => element.querySelector('.modal-close, button, a[href]')?.focus());
}
function destroyTrailerPlayer() {
  if (trailerLoadTimer) {
    clearTimeout(trailerLoadTimer);
    trailerLoadTimer = null;
  }
  if (trailerPlayer) {
    try {
      trailerPlayer.destroy();
    } catch (error) {
      console.error('NxtPlay could not destroy the YouTube trailer player:', error);
    }
  }
  trailerPlayer = null;
  trailerIframe = null;
  trailerPlayerReady = false;
  const frame = $('#trailer-frame');
  if (frame) frame.replaceChildren();
  const error = $('#trailer-error');
  if (error) {
    error.textContent = 'This trailer can’t be embedded.';
    error.classList.add('hidden');
  }
}
function closeModal(id) {
  const element = document.getElementById(id);
  if (!element) return;
  if (id === 'trailer-modal') destroyTrailerPlayer();
  element.classList.remove('open');
  element.setAttribute('aria-hidden', 'true');
  if (!$$('.modal-backdrop.open').length) document.body.classList.remove('modal-open');
  const returnTarget = modalReturnFocus.get(id);
  modalReturnFocus.delete(id);
  if (returnTarget && returnTarget.isConnected) {
    const ownerModal = returnTarget.closest('.modal-backdrop');
    if (!ownerModal || ownerModal.classList.contains('open')) {
      requestAnimationFrame(() => returnTarget.focus());
    }
  }
}
function fillDetail(movie) {
  $('#detail-art').style.backgroundImage = `linear-gradient(90deg,rgba(8,9,16,.2),transparent),url("${movie.backdrop}")`;
  $('#detail-kicker').textContent = `TMDB · ${movie.year}`;
  $('#detail-title').textContent = movie.title;
  $('#detail-meta').innerHTML = `<strong>★ ${escapeHTML(movie.rating)}</strong><span>${escapeHTML(movie.year)}</span><span>${escapeHTML(movie.runtime)}</span><span>${escapeHTML(movie.genres.join(' / ') || movie.genre)}</span>`;
  $('#detail-synopsis').textContent = movie.synopsis;
  $('#detail-cast').textContent = movie.cast || 'Cast details not available';
  $('#detail-runtime').textContent = movie.runtime;
  $('#detail-genre').textContent = movie.genres.join(', ') || movie.genre;
  $('#detail-save').innerHTML = watchlist.has(movie.id) ? '<i class="fa-solid fa-check" aria-hidden="true"></i> In my list' : '<i class="fa-regular fa-bookmark" aria-hidden="true"></i> My list';
  $('#detail-tmdb-link').href = movie.tmdbUrl;
}
async function openDetail(movie) {
  selectedMovie = movie;
  $('#detail-kicker').textContent = 'LOADING TMDB DETAILS';
  $('#detail-title').textContent = movie.title;
  $('#detail-meta').textContent = `${movie.year} · ★ ${movie.rating}`;
  $('#detail-synopsis').textContent = movie.synopsis;
  $('#detail-cast').textContent = 'Loading cast…';
  $('#detail-runtime').textContent = 'Loading…';
  $('#detail-genre').textContent = movie.genre;
  movie.trailerKey = null;
  $('#detail-trailer').classList.add('hidden');
  fillDetail(movie);
  $('#detail-cast').textContent = 'Loading cast…';
  $('#detail-trailer').classList.add('hidden');
  openModal('detail-modal');
  const selectedId = movie.id;
  try {
    const details = await tmdb(`movie/${encodeURIComponent(movie.id)}`);
    if (!selectedMovie || selectedMovie.id !== selectedId) return;
    const detailed = normaliseMovie(details, movie.category);
    detailed.runtime = formatRuntime(details.runtime);
    detailed.genres = (details.genres || []).map(genre => genre.name);
    detailed.genre = detailed.genres[0] || movie.genre;
    detailed.cast = (details.credits?.cast || []).slice(0, 5).map(person => person.name).filter(Boolean).join(', ') || 'Cast details unavailable';
    detailed.tmdbUrl = `https://www.themoviedb.org/movie/${encodeURIComponent(movie.id)}`;
    detailed.synopsis = details.overview || movie.synopsis;
    selectedMovie = detailed;
    movieMap.set(detailed.id, detailed);
    fillDetail(detailed);
    const youtubeVideos = (details.videos?.results || []).filter(video =>
      video.site === 'YouTube' && typeof video.key === 'string' && /^[A-Za-z0-9_-]{6,}$/.test(video.key)
    );
    const trailer = ['Trailer', 'Teaser', 'Clip']
      .map(type => youtubeVideos.find(video => video.type === type))
      .find(Boolean);
    detailed.trailerKey = trailer?.key || null;
    selectedMovie = detailed;
    if (detailed.trailerKey) {
      $('#detail-trailer').classList.remove('hidden');
    } else {
      $('#detail-trailer').classList.add('hidden');
    }
  } catch (error) {
    $('#detail-cast').textContent = 'Cast details unavailable';
    $('#detail-runtime').textContent = movie.runtime || 'Not listed';
  }
}
function updateWatchlist() {
  try { localStorage.setItem('nxtplay-watchlist', JSON.stringify([...watchlist])); } catch (error) {}
  $('#watchlist-count').textContent = watchlist.size;
  if (selectedMovie) {
    $('#detail-save').innerHTML = watchlist.has(selectedMovie.id) ? '<i class="fa-solid fa-check" aria-hidden="true"></i> In my list' : '<i class="fa-regular fa-bookmark" aria-hidden="true"></i> My list';
  }
  if (heroMovie && $('#hero-save')) $('#hero-save').innerHTML = watchlist.has(heroMovie.id) ? '<i class="fa-solid fa-check" aria-hidden="true"></i><span>Saved</span>' : '<i class="fa-regular fa-bookmark" aria-hidden="true"></i><span>Save</span>';
}

renderGenres();
$('#hero-watch').addEventListener('click', () => { if (heroMovie) openDetail(heroMovie); });
$('#hero-details').addEventListener('click', () => { if (heroMovie) openDetail(heroMovie); });
$('#genre-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-genre]');
  if (!button) return;
  activeGenre = button.dataset.genre;
  showingWatchlist = false;
  renderGenres();
  renderSearchView();
});
$('#search-input').addEventListener('input', () => {
  clearTimeout(searchTimer);
  showingWatchlist = false;
  searchTimer = setTimeout(runSearch, 350);
});
$('#search-input').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.target.value = '';
    activeGenre = 'All titles';
    showingWatchlist = false;
    searchResults = [];
    renderGenres();
    renderSearchView();
  }
});
document.addEventListener('click', event => {
  const card = event.target.closest('[data-movie]');
  if (card) {
    const movie = movieMap.get(String(card.dataset.movie));
    if (movie) openDetail(movie);
  }
});
document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && document.activeElement.matches('[data-movie]')) {
    event.preventDefault();
    const movie = movieMap.get(String(document.activeElement.dataset.movie));
    if (movie) openDetail(movie);
  }
  const openModals = $$('.modal-backdrop.open');
  const activeModal = openModals[openModals.length - 1] || null;
  if (event.key === 'Escape' && activeModal) closeModal(activeModal.id);
  if (event.key === 'Tab' && activeModal) {
    const focusables = [...activeModal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])')].filter(node => node.offsetParent !== null);
    if (focusables.length) {
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }
});
$$('[data-scroll]').forEach(button => button.addEventListener('click', () => {
  const track = document.getElementById(button.dataset.scroll);
  track.scrollBy({ left: Number(button.dataset.dir) * track.clientWidth * .8, behavior: 'smooth' });
}));
$$('[data-close]').forEach(button => button.addEventListener('click', () => closeModal(button.dataset.close)));
$$('.modal-backdrop').forEach(backdrop => backdrop.addEventListener('click', event => {
  if (event.target === backdrop) closeModal(backdrop.id);
}));
$('#detail-save').addEventListener('click', () => {
  if (!selectedMovie) return;
  if (watchlist.has(selectedMovie.id)) {
    watchlist.delete(selectedMovie.id);
    toast('Removed from My List');
  } else {
    watchlist.add(selectedMovie.id);
    toast('Added to My List');
  }
  updateWatchlist();
  if (showingWatchlist) renderSearchView();
});
$('#watchlist-toggle').addEventListener('click', () => {
  activeGenre = 'All titles';
  $('#search-input').value = '';
  searchResults = [];
  showingWatchlist = true;
  renderGenres();
  renderSearchView();
  $('#search-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#mobile-menu').addEventListener('click', () => {
  const menu = $('.main-nav'); const open = menu.classList.toggle('open');
  $('#mobile-menu').setAttribute('aria-expanded', String(open));
});
$$('.nav-link').forEach(link => link.addEventListener('click', () => {
  $('.main-nav').classList.remove('open'); $('#mobile-menu').setAttribute('aria-expanded', 'false');
  $$('.nav-link').forEach(item => item.classList.toggle('active', item === link));
}));
window.addEventListener('scroll', () => $('.site-header')?.classList.toggle('is-scrolled', window.scrollY > 24), { passive: true });
$('#hero-prev').addEventListener('click', () => { showHeroAt(heroIndex - 1); startHeroRotation(); });
$('#hero-next').addEventListener('click', () => { showHeroAt(heroIndex + 1); startHeroRotation(); });
$('#hero-save').addEventListener('click', () => {
  if (!heroMovie) return;
  if (watchlist.has(heroMovie.id)) { watchlist.delete(heroMovie.id); toast('Removed from My List'); }
  else { watchlist.add(heroMovie.id); toast('Added to My List'); }
  updateWatchlist();
});
function showTrailerError(message, reason) {
  const error = $('#trailer-error');
  if (error) {
    error.textContent = message;
    error.classList.remove('hidden');
  }
  if (reason) console.error('NxtPlay trailer playback error:', reason);
}
function attachYouTubeTrailerPlayer() {
  if (!youtubeApiReady || !window.YT || !window.YT.Player || !trailerIframe ||
      !trailerIframe.isConnected || trailerPlayer) return;
  const playerFrame = trailerIframe;
  const videoKey = playerFrame.dataset.videoKey || 'unknown';
  try {
    trailerPlayer = new window.YT.Player(playerFrame.id, {
      events: {
        onReady: () => {
          if (trailerIframe !== playerFrame) return;
          trailerPlayerReady = true;
          if (trailerLoadTimer) {
            clearTimeout(trailerLoadTimer);
            trailerLoadTimer = null;
          }
        },
        onError: event => {
          if (trailerIframe !== playerFrame || !playerFrame.isConnected) return;
          if (trailerLoadTimer) {
            clearTimeout(trailerLoadTimer);
            trailerLoadTimer = null;
          }
          const code = Number(event.data);
          if ([101, 150, 152].includes(code)) {
            showTrailerError('This trailer can’t be embedded.', 'YouTube IFrame API error ' + code + ' for video ' + videoKey);
          } else if (code === 153) {
            showTrailerError('YouTube could not verify the page referrer. Please try again.', 'YouTube IFrame API error ' + code + ' for video ' + videoKey);
          } else {
            showTrailerError('This trailer could not be loaded. Please try another video.', 'YouTube IFrame API error ' + code + ' for video ' + videoKey);
          }
        }
      }
    });
    trailerLoadTimer = setTimeout(() => {
      if (trailerIframe === playerFrame && !trailerPlayerReady && playerFrame.isConnected) {
        showTrailerError('The trailer player did not respond. Please check your connection and try again.',
          'YouTube player ready timeout for video ' + videoKey);
      }
    }, 15000);
  } catch (error) {
    showTrailerError('This trailer could not be loaded. Please try again.', error);
  }
}
function ensureYouTubeIframeAPI() {
  if (window.YT && window.YT.Player) {
    youtubeApiReady = true;
    attachYouTubeTrailerPlayer();
    return;
  }
  if (youtubeApiLoading) return;
  youtubeApiLoading = true;
  const previousReady = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    youtubeApiReady = true;
    if (typeof previousReady === 'function') previousReady();
    attachYouTubeTrailerPlayer();
  };
  const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
  if (existingScript) return;
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.async = true;
  script.addEventListener('error', () => {
    youtubeApiLoading = false;
    console.error('NxtPlay could not load the YouTube IFrame API. The inline iframe remains available without API error reporting.');
  }, { once: true });
  document.head.appendChild(script);
}
$('#detail-trailer').addEventListener('click', event => {
  event.preventDefault();
  const videoKey = selectedMovie?.trailerKey;
  if (!videoKey) return;

  const frame = $('#trailer-frame');
  const error = $('#trailer-error');
  const title = selectedMovie.title || 'NxtPlay';
  destroyTrailerPlayer();
  error.classList.add('hidden');
  error.textContent = 'This trailer can’t be embedded.';
  $('#trailer-title').textContent = title;
  $('#trailer-caption-copy').textContent = 'Official trailer';

  // Create and append the iframe synchronously in the user click handler.
  // This preserves the user gesture for autoplay in mobile browsers.
  const iframe = document.createElement('iframe');
  iframe.id = 'trailer-iframe';
  iframe.dataset.videoKey = videoKey;
  const embedUrl = new URL('https://www.youtube.com/embed/' + encodeURIComponent(videoKey));
  embedUrl.searchParams.set('autoplay', '1');
  embedUrl.searchParams.set('playsinline', '1');
  embedUrl.searchParams.set('rel', '0');
  embedUrl.searchParams.set('enablejsapi', '1');
  embedUrl.searchParams.set('origin', window.location.origin);
  iframe.src = embedUrl.toString();
  iframe.title = 'Official trailer: ' + title;
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.loading = 'eager';
  iframe.addEventListener('error', () => {
    showTrailerError('This trailer could not be loaded. Please check your connection and try again.',
      'iframe element error for video ' + videoKey);
  }, { once: true });
  trailerIframe = iframe;
  trailerPlayerReady = false;
  frame.appendChild(iframe);
  openModal('trailer-modal');
  ensureYouTubeIframeAPI();
});
$('#detail-stream').addEventListener('click', () => {
  if (!selectedMovie) return;
  $('#player-title').textContent = selectedMovie.title;
  $('#player-caption-copy').textContent = 'Streaming is not enabled in this discovery demo. Playback sources can be connected separately.';
  openModal('player-modal');
});
$('#player-play').addEventListener('click', () => toast('No playback source is connected yet.'));
$('#detail-download').addEventListener('click', () => $('#download-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
document.addEventListener('click', event => { if (event.target.closest('[data-retry]')) loadCatalogue(); });
document.addEventListener('keydown', event => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $('#search-input').focus();
  }
});
loadCatalogue();
