// Morgenens story som almindeligt opslag på X (@mrmesserschmidt). Morten 30/11-2026: kun morgenen.
// Billedet hentes som JPEG, uploades til X og lægges op med en kort tekst og et link.
// Nøglerne (OAuth 1.0a, læse og skrive) logges aldrig og kommer aldrig med i fejlbeskeder.

const crypto = require('crypto');
const plan = require('./plan');

const API = 'https://api.x.com/2';
const FRIST = 15000; // samlet frist for hele X-delen, så kørslen holder sig under 60 sekunder
const MAKS_TEGN = 280;
const LINK_TEGN = 23; // X tæller ethvert link som 23 tegn

class XFejl extends Error {
  constructor(besked, art) {
    super(besked);
    this.art = art;
  }
}

function medLink(tekst, link) {
  const ren = String(tekst || '').replace(/—/g, '–').replace(/\s+/g, ' ').trim();
  const plads = MAKS_TEGN - LINK_TEGN - 2;
  const kort = ren.length > plads ? ren.slice(0, plads - 1).trimEnd() + '…' : ren;
  return `${kort}\n\n${link}`;
}

// Faste tekster, godkendt af Morten 30/11-2026. Andre typer lægges ikke på X.
function xTekst(type, { afsnit, video } = {}) {
  if (type === 'podcast') return afsnit && afsnit.titel && afsnit.slug ? medLink(`Ny episode af Ikke et ord om politik: ${afsnit.titel}`, plan.afsnitUrl(afsnit)) : null;
  if (type === 'youtube') return video && video.id && video.titel ? medLink(video.titel, `https://www.youtube.com/watch?v=${video.id}`) : null;
  if (type === 'benzin') return medLink('Dagens benzin- og dieselpriser', 'https://dfpriser.dk');
  if (type === 'el') return medLink('Dagens elpriser', 'https://dfpriser.dk/el');
  if (type === 'mortensaften') return medLink('Ugens Mortens aften', 'https://mortensaften.dk');
  return null;
}

function kod(s) {
  return encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function signatur(metode, url, params, consumerSecret, tokenSecret) {
  const par = Object.keys(params).map((n) => [kod(n), kod(params[n])]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
  const grund = [metode.toUpperCase(), kod(url), kod(par.map(([n, v]) => `${n}=${v}`).join('&'))].join('&');
  return crypto.createHmac('sha1', `${kod(consumerSecret)}&${kod(tokenSecret)}`).update(grund).digest('base64');
}

// JSON-kroppe indgår ikke i signaturen, kun oauth-felterne.
function header(metode, url, n, nu = Date.now(), nonce = crypto.randomBytes(16).toString('hex')) {
  const o = {
    oauth_consumer_key: n.apiKey,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(nu / 1000)),
    oauth_token: n.accessToken,
    oauth_version: '1.0',
  };
  o.oauth_signature = signatur(metode, url, o, n.apiSecret, n.accessSecret);
  return 'OAuth ' + Object.keys(o).map((k) => `${kod(k)}="${kod(o[k])}"`).join(', ');
}

function art(status) {
  if (status === 401 || status === 403) return 'rettighed';
  if (status === 402) return 'kredit';
  if (status === 429) return 'graense';
  return 'x_fejl';
}

function opretX({ fetch: hent = fetch, frist = FRIST } = {}) {
  async function kald(url, opt, signal) {
    let res;
    try {
      res = await hent(url, { ...opt, signal });
    } catch (e) {
      throw new XFejl(signal.aborted ? 'X svarede ikke inden for fristen' : 'Kunne ikke nå X', 'netvaerk');
    }
    if (!res.ok) {
      let detalje = '';
      try {
        const j = await res.json();
        detalje = [j.title, j.detail].filter(Boolean).join(': ');
      } catch { /* tomt svar */ }
      throw new XFejl(`X svarede ${res.status}${detalje ? ` (${detalje})` : ''}`.slice(0, 300), art(res.status));
    }
    return res.json();
  }

  async function opslag(n, { billedUrl, tekst }) {
    if (!n || !n.apiKey || !n.apiSecret || !n.accessToken || !n.accessSecret) throw new XFejl('X-nøglerne mangler i Vercel', 'ikke_opsat');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), frist);
    try {
      let billede;
      try {
        const r = await hent(billedUrl, { signal: ctrl.signal, cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        billede = Buffer.from(await r.arrayBuffer()).toString('base64');
      } catch {
        throw new XFejl('Kunne ikke hente billedet til X', 'billede');
      }
      const upUrl = `${API}/media/upload`;
      const up = await kald(upUrl, {
        method: 'POST',
        headers: { Authorization: header('POST', upUrl, n), 'Content-Type': 'application/json' },
        body: JSON.stringify({ media: billede, media_category: 'tweet_image' }),
      }, ctrl.signal);
      const mediaId = up && up.data && up.data.id;
      if (!mediaId) throw new XFejl('X gav intet id for billedet', 'x_fejl');
      const pUrl = `${API}/tweets`;
      const p = await kald(pUrl, {
        method: 'POST',
        headers: { Authorization: header('POST', pUrl, n), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: tekst, media: { media_ids: [String(mediaId)] } }),
      }, ctrl.signal);
      return { id: p && p.data && p.data.id };
    } finally {
      clearTimeout(t);
    }
  }

  return { opslag };
}

module.exports = { xTekst, signatur, opretX, XFejl, FRIST };
