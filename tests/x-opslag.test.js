import { describe, it, expect } from 'vitest';
import x from '../lib/facebook/x-opslag.js';
import k from '../lib/facebook/koersel.js';
import kilder from '../lib/facebook/kilder.js';

// Mandag 30/11-2026: podcast kl. 9 og YouTube kl. 19 i ugeplanen. Tirsdag 1/12 er særdag (to-kroner).
const MANDAG_KL_9 = new Date('2026-11-30T08:00:00Z');
const MANDAG_KL_19 = new Date('2026-11-30T18:00:00Z');
const TIRSDAG_8_12_KL_9 = new Date('2026-12-08T08:00:00Z'); // el
const ONSDAG_KL_9 = new Date('2026-12-02T08:00:00Z'); // benzin

const NOEGLER = { apiKey: 'k', apiSecret: 's', accessToken: 't', accessSecret: 'ts' };
const afsnit = { id: '9', titel: 'Daniel Wass: Stopper mens legen er god', slug: 'daniel-wass', beskrivelse: ['Om.'], billede: 'https://b/9.jpg' };

function falskMeta() {
  const kald = [];
  return {
    kald,
    async fotoOpslag() { return { id: 'p' }; },
    async story(side, n, billede) { kald.push({ type: 'story', billede }); return { id: 's1' }; },
    async instagramStory(konto, n, billede) { kald.push({ type: 'igstory', billede }); return { id: 'i1' }; },
  };
}

function falskX(fejl) {
  const kald = [];
  return { kald, async opslag(noegler, ind) { kald.push(ind); if (fejl) throw fejl; return { id: 'x1' }; } };
}

function ind(over = {}, xcfg = {}) {
  return {
    nu: MANDAG_KL_9,
    tilstand: 'live',
    status: { initialiseret: true, sete: ['9'], stories: {}, log: [] },
    hentAfsnit: async () => [afsnit],
    hentBenzin: async () => ({ benzin: { prisOere: 1349 } }),
    hentEl: async () => ({ vest: 1 }),
    hentVideo: async () => ({ id: 'abc', titel: 'Min nye video' }),
    meta: falskMeta(),
    x: falskX(),
    cfg: {
      sider: { podcast: { id: 'POD', noegle: 'n1' }, politiker: { id: 'POL', noegle: 'n2' } },
      instagram: { id: 'IG', noegle: 'n2' },
      mortensaftenFra: '2026-11-06',
      godkendt: [],
      x: { tilstand: 'live', noegler: NOEGLER, ...xcfg },
      billedUrl: (type, dato, fmt = 'png') => `https://mrmesserschmidt.dk/facebook/billede/${type}/${dato}.${fmt}`,
    },
    ...over,
  };
}

describe('tekster til X', () => {
  it('podcast: titel og link til afsnittets side', () => {
    const t = x.xTekst('podcast', { afsnit });
    expect(t).toContain('Ny episode af Ikke et ord om politik: Daniel Wass');
    expect(t).toContain('https://mrmesserschmidt.dk/podcast/daniel-wass');
  });
  it('youtube: videoens titel og link', () => {
    expect(x.xTekst('youtube', { video: { id: 'abc', titel: 'Min nye video' } })).toBe('Min nye video\n\nhttps://www.youtube.com/watch?v=abc');
  });
  it('priser og Mortens aften har faste tekster', () => {
    expect(x.xTekst('benzin', {})).toBe('Dagens benzin- og dieselpriser\n\nhttps://dfpriser.dk');
    expect(x.xTekst('el', {})).toBe('Dagens elpriser\n\nhttps://dfpriser.dk/el');
    expect(x.xTekst('mortensaften', {})).toBe('Ugens Mortens aften\n\nhttps://mortensaften.dk');
  });
  it('typer uden godkendt tekst giver null', () => {
    expect(x.xTekst('to-kroner', {})).toBeNull();
    expect(x.xTekst('podcast', {})).toBeNull();
    expect(x.xTekst('youtube', {})).toBeNull();
  });
  it('ingen lange tankestreger og højst 280 tegn', () => {
    const t = x.xTekst('podcast', { afsnit: { ...afsnit, titel: 'A — B ' + 'x'.repeat(400) } });
    expect(t).not.toContain('—');
    // X tæller et link som 23 tegn
    expect(t.replace(/https:\/\/\S+/, 'x'.repeat(23)).length).toBeLessThanOrEqual(280);
    expect(t).toContain('https://mrmesserschmidt.dk/podcast/daniel-wass');
  });
});

describe('OAuth 1.0a-signatur', () => {
  it('giver X\' eget eksempel', () => {
    const sig = x.signatur('POST', 'https://api.twitter.com/1.1/statuses/update.json', {
      status: 'Hello Ladies + Gentlemen, a signed OAuth request!',
      include_entities: 'true',
      oauth_consumer_key: 'xvz1evFS4wEEPTGEFPHBog',
      oauth_nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg',
      oauth_signature_method: 'HMAC-SHA1',
      oauth_timestamp: '1318622958',
      oauth_token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb',
      oauth_version: '1.0',
    }, 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw', 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE');
    expect(sig).toBe('hCtSmYh+iHYCEqBWrE7C7hYmtUk=');
  });
});

describe('afsendelse til X', () => {
  function falskFetch(svar = {}) {
    const kald = [];
    const f = async (url, opt = {}) => {
      kald.push({ url, opt });
      if (url.includes('/facebook/billede/')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
      if (url.endsWith('/2/media/upload')) return svar.upload || { ok: true, status: 200, json: async () => ({ data: { id: 'm1' } }) };
      if (url.endsWith('/2/tweets')) return svar.tweet || { ok: true, status: 201, json: async () => ({ data: { id: 'x9' } }) };
      throw new Error('ukendt ' + url);
    };
    f.kald = kald;
    return f;
  }

  it('henter billedet, uploader det og lægger opslaget op med billedet', async () => {
    const f = falskFetch();
    const r = await x.opretX({ fetch: f }).opslag(NOEGLER, { billedUrl: 'https://mrmesserschmidt.dk/facebook/billede/el/2026-12-08.jpg', tekst: 'Hej' });
    expect(r.id).toBe('x9');
    const upload = f.kald.find((c) => c.url.endsWith('/2/media/upload'));
    expect(JSON.parse(upload.opt.body)).toEqual({ media: 'AQID', media_category: 'tweet_image' });
    expect(upload.opt.headers.Authorization).toMatch(/^OAuth oauth_consumer_key="k".*oauth_signature="/);
    const tweet = f.kald.find((c) => c.url.endsWith('/2/tweets'));
    expect(JSON.parse(tweet.opt.body)).toEqual({ text: 'Hej', media: { media_ids: ['m1'] } });
  });

  it('afvist af X giver en fejl med statuskoden og uden nøgler i beskeden', async () => {
    const f = falskFetch({ tweet: { ok: false, status: 403, json: async () => ({ title: 'Forbidden', detail: 'not permitted' }) } });
    await expect(x.opretX({ fetch: f }).opslag(NOEGLER, { billedUrl: 'https://mrmesserschmidt.dk/facebook/billede/el/d.jpg', tekst: 'Hej' }))
      .rejects.toMatchObject({ art: 'rettighed' });
  });

  it('mangler nøgler, kaldes X slet ikke', async () => {
    const f = falskFetch();
    await expect(x.opretX({ fetch: f }).opslag({ apiKey: '' }, { billedUrl: 'u', tekst: 'Hej' })).rejects.toMatchObject({ art: 'ikke_opsat' });
    expect(f.kald).toHaveLength(0);
  });
});

describe('X i den daglige kørsel', () => {
  it('morgen og live: samme JPEG som Instagram lægges på X med podcastteksten', async () => {
    const i = ind();
    const r = await k.koer(i);
    expect(r.story.x).toMatchObject({ resultat: 'lagt', id: 'x1' });
    expect(i.x.kald).toHaveLength(1);
    expect(i.x.kald[0].billedUrl).toBe('https://mrmesserschmidt.dk/facebook/billede/podcast/2026-11-30.jpg');
    expect(i.x.kald[0].tekst).toContain('Daniel Wass');
    expect(i.status.stories['2026-11-30'].x.resultat).toBe('lagt');
    expect(i.status.log.some((l) => l.hvad === 'xopslag' && l.resultat === 'lagt')).toBe(true);
  });

  it('aftenens story kommer ikke på X', async () => {
    const i = ind({ nu: MANDAG_KL_19 });
    i.status.stories['2026-11-30'] = { type: 'podcast', resultat: 'lagt' };
    const r = await k.koer(i);
    expect(r.aften.resultat).toBe('lagt');
    expect(i.x.kald).toHaveLength(0);
    expect(r.aften.x).toBeUndefined();
  });

  it('højst én gang pr. dag', async () => {
    const i = ind();
    await k.koer(i);
    await k.koer(i);
    expect(i.x.kald).toHaveLength(1);
  });

  it('X_TILSTAND=kladde: intet sendes, men teksten gemmes til kladdesiden', async () => {
    const i = ind({}, { tilstand: 'kladde' });
    const r = await k.koer(i);
    expect(i.x.kald).toHaveLength(0);
    expect(r.story.x.resultat).toBe('kladde');
    expect(r.story.x.tekst).toContain('Daniel Wass');
  });

  it('X_TILSTAND=fra: intet sendes og intet noteres', async () => {
    const i = ind({}, { tilstand: 'fra' });
    const r = await k.koer(i);
    expect(i.x.kald).toHaveLength(0);
    expect(r.story.x).toBeUndefined();
  });

  it('storyen selv er kladde: X er også kladde', async () => {
    const i = ind({ tilstand: 'kladde' });
    i.cfg.godkendt = [];
    // Podcast står på listen over formater godkendt i chatten via kilder; her tom, så storyen er kladde.
    const r = await k.koer(i);
    expect(r.story.resultat).toBe('kladde');
    expect(i.x.kald).toHaveLength(0);
    expect(r.story.x.resultat).toBe('kladde');
  });

  it('fejler X, er Facebook og Instagram lagt op, og fejlen noteres', async () => {
    const fejl = Object.assign(new Error('X svarede 403'), { art: 'rettighed' });
    const i = ind({ x: falskX(fejl) });
    const r = await k.koer(i);
    expect(r.story.resultat).toBe('lagt');
    expect(r.story.instagram.resultat).toBe('lagt');
    expect(r.story.x).toMatchObject({ resultat: 'fejl', art: 'rettighed' });
  });

  it('en fejlet X-kørsel prøves ikke igen samme dag', async () => {
    const fejl = Object.assign(new Error('nede'), { art: 'netvaerk' });
    const i = ind({ x: falskX(fejl) });
    await k.koer(i);
    await k.koer(i);
    expect(i.x.kald).toHaveLength(1);
  });

  it('type uden X-tekst (to-kroner) springes over på X', async () => {
    const i = ind({ nu: new Date('2026-12-01T08:00:00Z') });
    i.cfg.godkendt = ['to-kroner'];
    const r = await k.koer(i);
    expect(r.story.resultat).toBe('lagt');
    expect(i.x.kald).toHaveLength(0);
    expect(r.story.x.resultat).toBe('ingen_tekst');
  });

  it('el og benzin får de faste tekster', async () => {
    const el = ind({ nu: TIRSDAG_8_12_KL_9 });
    await k.koer(el);
    expect(el.x.kald[0].tekst).toBe('Dagens elpriser\n\nhttps://dfpriser.dk/el');
    const benzin = ind({ nu: ONSDAG_KL_9 });
    await k.koer(benzin);
    expect(benzin.x.kald[0].tekst).toBe('Dagens benzin- og dieselpriser\n\nhttps://dfpriser.dk');
  });

  it('kan podcastfeedet ikke hentes, springes X over i stedet for at gætte en titel', async () => {
    const i = ind({ hentAfsnit: async () => { throw new Error('feed nede'); } });
    const r = await k.koer(i);
    expect(r.story.resultat).toBe('lagt');
    expect(i.x.kald).toHaveLength(0);
    expect(r.story.x.resultat).toBe('ingen_tekst');
  });
});

describe('indstillinger', () => {
  it('X er slukket, medmindre X_TILSTAND er sat', () => {
    const gem = { ...process.env };
    delete process.env.X_TILSTAND;
    expect(kilder.miljoe().x.tilstand).toBe('fra');
    process.env.X_TILSTAND = 'LIVE';
    process.env.X_API_KEY = 'a';
    expect(kilder.miljoe().x).toMatchObject({ tilstand: 'live', noegler: { apiKey: 'a' } });
    process.env.X_TILSTAND = 'noget';
    expect(kilder.miljoe().x.tilstand).toBe('fra');
    process.env = gem;
  });
});
