import axios from 'axios';


const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/';

const client = axios.create({
  baseURL: `${BASE_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 120000
});

client.interceptors.request.use(config => {
  const token = localStorage.getItem('zeredia_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
}, err => Promise.reject(err));

// Hard stop so a misbehaving `next` link can never cause an endless loop.
const MAX_PAGES = 200;
// How many follow-up pages are requested at the same time.
const PAGE_CONCURRENCY = 4;

// One refresh at a time: with refresh-token rotation + blacklisting, two
// parallel refreshes with the same token would make the second one fail.
let refreshPromise = null;
const refreshAccessToken = () => {
  if (!refreshPromise) {
    const refresh = localStorage.getItem('zeredia_refresh');
    refreshPromise = axios
      .post(`${BASE_URL}/api/v1/auth/refresh/`, { refresh }, { timeout: 30000 })
      .then(r => {
        localStorage.setItem('zeredia_token', r.data.access);
        if (r.data.refresh) localStorage.setItem('zeredia_refresh', r.data.refresh);
        return r.data.access;
      })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

client.interceptors.response.use(
  async res => {
    // Normalize DRF-style paginated responses so callers always get a plain array.
    // Requests that need the pagination metadata (count, page, ...) - e.g. the
    // History page - opt out with `{ rawResponse: true }` in the axios config.
    if (!res.config?.rawResponse && res.data && Array.isArray(res.data.results)) {
      let all = res.data.results;
      let next = res.data.next;
      let pages = 1;

      // The backend paginates (25 per page by default). Follow every `next`
      // link so callers get the COMPLETE list, not just page 1 - otherwise
      // records beyond the first page are invisible in the UI (and e.g. a
      // duplicate room number can't be spotted before the API rejects it).
      // We rebuild the request from the original url/params + ?page=N rather
      // than trusting the absolute `next` URL, which can carry the wrong
      // scheme/host behind a proxy.
      // Page 1 is already here (the backend syncs on it before returning), so the
      // remaining pages can be requested in parallel instead of one after another.
      const firstCount = res.data.count;
      if (next && Number.isFinite(firstCount) && all.length > 0) {
        const totalPages = Math.min(Math.ceil(firstCount / all.length), MAX_PAGES);
        const pageNumbers = [];
        for (let n = 2; n <= totalPages; n += 1) pageNumbers.push(n);
        const pageResults = new Array(pageNumbers.length);
        let lastNext = null;
        let cursor = 0;
        let failed = false;
        const worker = async () => {
          while (!failed && cursor < pageNumbers.length) {
            const idx = cursor;
            cursor += 1;
            const nextRes = await client.get(res.config.url, {
              params: { ...(res.config.params || {}), page: pageNumbers[idx] },
              rawResponse: true
            });
            pageResults[idx] = Array.isArray(nextRes.data?.results) ? nextRes.data.results : [];
            if (idx === pageNumbers.length - 1) lastNext = nextRes.data?.next ?? null;
          }
        };
        try {
          await Promise.all(
            Array.from({ length: Math.min(PAGE_CONCURRENCY, pageNumbers.length) }, worker)
          );
          pageResults.forEach(rows => { all = all.concat(rows); });
          pages = totalPages;
          // Rows added meanwhile show up as one more page: keep following it below.
          next = lastNext;
        } catch {
          // A parallel page failed (server busy, timeout, ...). Throw the partial result away and
          // fall through to the one-page-at-a-time loop below, which behaves exactly as before
          // (same retries-free walk, same error if the server really is failing).
          failed = true;
        }
      }

      while (next && pages < MAX_PAGES) {
        let page;
        try {
          page = new URL(next, window.location.origin).searchParams.get('page');
        } catch {
          break;
        }
        if (!page) break;
        const nextRes = await client.get(res.config.url, {
          params: { ...(res.config.params || {}), page },
          rawResponse: true
        });
        const results = nextRes.data?.results;
        if (!Array.isArray(results)) break;
        all = all.concat(results);
        next = nextRes.data.next;
        pages += 1;
      }

      // Safety net: never hand callers the same record twice (e.g. if a page
      // boundary ever overlaps), keyed by `id` when records have one.
      const seenIds = new Set();
      all = all.filter(item => {
        const id = item && typeof item === 'object' ? item.id : undefined;
        if (id === undefined || id === null) return true;
        if (seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      });

      res.data = all;
    }
    return res;
  },
  async err => {
    const original = err.config;
    const status = err.response?.status;
    const url = original?.url || '';
    const isAuthCall = url.includes('/v1/auth/login/') || url.includes('/v1/auth/refresh/');

    // Silent token refresh: on 401, swap the refresh token for a new access
    // token and retry the request once. Only log out if that also fails.
    if (status === 401 && original && !original._retried && !isAuthCall && localStorage.getItem('zeredia_refresh')) {
      original._retried = true;
      try {
        const newAccess = await refreshAccessToken();
        original.headers = { ...(original.headers || {}), Authorization: `Bearer ${newAccess}` };
        return client(original);
      } catch {
        // fall through to logout below
      }
    }

    if (status === 401 && !isAuthCall) {
      localStorage.removeItem('zeredia_token');
      localStorage.removeItem('zeredia_refresh');
      localStorage.removeItem('zeredia_user');
      window.dispatchEvent(new Event('zeredia_logout'));
    }

    // The backend's custom_exception_handler always responds with
    // {detail, errors} (see apps/common/exceptions.py), never a `message`
    // field. Every page's catch block reads `err.response.data.message`,
    // so without this it always falls through to a generic hardcoded
    // string and the real reason (e.g. "Exceeds the remaining commission
    // balance of 42.00") never reaches the user. Derive `message` here,
    // once, so every existing call site starts surfacing real errors.
    const data = err.response?.data;
    if (data && typeof data === 'object' && data.message === undefined) {
      const firstFieldError = data.errors && typeof data.errors === 'object'
        ? Object.values(data.errors).flat().find(Boolean)
        : null;
      data.message = firstFieldError || data.detail || 'Request failed.';
    }

    return Promise.reject(err);
  }
);

export default client;