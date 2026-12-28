const endpoint = 'https://hugslinks-card-app.netlify.app/.netlify/functions/music-cards';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function token() {
  try { return JSON.parse(sessionStorage.getItem('hugs-card-sender') || 'null')?.session; }
  catch { return null; }
}

function signIn(returnTo) {
  try {
    sessionStorage.setItem('hugs-music-return', returnTo);
    sessionStorage.removeItem('hugs-card-sender');
  } catch {}
  location.assign('/app/#account');
}

async function request(action, { id, chunk, method = 'GET', payload, signal, complimentary = false } = {}) {
  const url = new URL(endpoint);
  const bearer = token();
  if (!bearer) throw Object.assign(Error('Sign in to open your music card.'), { status: 401 });
  url.searchParams.set('action', action);
  if (id) url.searchParams.set('id', id);
  if (complimentary) url.searchParams.set('complimentary','1');
  if (chunk !== undefined) url.searchParams.set('chunk', chunk);
  const headers = { Authorization: 'Bearer ' + bearer };
  if (payload) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, { method, headers, body: payload ? JSON.stringify(payload) : undefined,
    cache: 'no-store', referrerPolicy: 'no-referrer', signal });
  if (response.ok && action === 'audio') return response.arrayBuffer();
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(data.error || 'Music cards are unavailable.'), { status: response.status });
  return data;
}

async function availability() {
  const url = new URL(endpoint); url.searchParams.set('action','availability');
  try { const res=await fetch(url,{cache:'no-store',referrerPolicy:'no-referrer'}); return res.ok?await res.json():{}; } catch { return {}; }
}
export { request, signIn, uuid, token, availability };
