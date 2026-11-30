import { describe, it, expect } from 'vitest';
import p from '../lib/facebook/plan.js';
import { mortensaftenLayout, tegn } from '../lib/facebook/billede.js';
import { variantFor, maUdgave } from '../api/facebook-billede.js';

// 2026-12-07 er en mandag. Vintertid: dansk tid = UTC+1.
const kl9 = (dato) => new Date(`${dato}T08:00:00Z`);
const kl19 = (dato) => new Date(`${dato}T18:00:00Z`);
const fra = '2026-11-06';
const UGE = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

describe('ny ugeplan (Morten 30/11-2026)', () => {
  it('kl. 9 mandag til søndag', () => {
    expect(UGE.map((d) => p.storyType(kl9(d), fra))).toEqual(['podcast', 'el', 'benzin', 'youtube', 'benzin', 'youtube', 'podcast']);
  });
  it('kl. 19 mandag til søndag – podcasten fredag, når afsnittet udkommer', () => {
    expect(UGE.map((d) => p.storyType(kl19(d), fra, 'aften'))).toEqual(['youtube', 'podcast', 'mortensaften', 'mortensaften', 'podcast', 'mortensaften', 'mortensaften']);
  });
  it('1. december kl. 9 er stadig 2-kroners-storyen, med el som reserve', () => {
    expect(p.storyType(kl9('2026-12-01'), fra)).toBe('to-kroner');
    expect(p.reserveType(kl9('2026-12-01'), 'morgen')).toBe('el');
  });
  it('YouTube uden ny video: benzin om morgenen, podcast om aftenen', () => {
    expect(p.reserveType(kl9('2026-12-10'), 'morgen')).toBe('benzin');
    expect(p.reserveType(kl9('2026-12-12'), 'morgen')).toBe('benzin');
    expect(p.reserveType(kl19('2026-12-07'), 'aften')).toBe('podcast');
  });
  it('Mortens aften har én udgave pr. ugedag', () => {
    expect(['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'].map(p.maUdgave)).toEqual(['onsdag', 'torsdag', 'loerdag', 'soendag']);
  });
  it('ugens brev hører til ISO-ugen, som på mortensaften.dk', () => {
    expect(p.isoUge('2026-12-10')).toBe('2026-50');
    expect(p.isoUge('2027-01-07')).toBe('2027-01');
  });
});

describe('torsdagens »Ude nu« kun, når brevet er sendt', () => {
  const svar = (ok) => async () => ({ ok });
  it('brevet ligger på mortensaften.dk: »Ude nu«', async () => {
    expect(await maUdgave('2026-12-10', 'https://m', svar(true))).toBe('torsdag');
  });
  it('brevet mangler, eller siden svarer ikke: lørdagsudgaven', async () => {
    expect(await maUdgave('2026-12-10', 'https://m', svar(false))).toBe('loerdag');
    expect(await maUdgave('2026-12-10', 'https://m', async () => { throw new Error('nede'); })).toBe('loerdag');
  });
  it('de andre dage tjekkes intet', async () => {
    expect(await maUdgave('2026-12-09', 'https://m', async () => { throw new Error('må ikke kaldes'); })).toBe('onsdag');
  });
  it('kontrollen spørger efter ugens brev', async () => {
    let url;
    await maUdgave('2026-12-10', 'https://m', async (u) => { url = u; return { ok: true }; });
    expect(url).toBe('https://m/ugebreve/2026-50');
  });
});

describe('den nye Mortens aften-grafik', () => {
  const tekst = (n) => JSON.stringify(n);
  it('de fire godkendte udgaver med overskrift og tilmelding', () => {
    expect(tekst(mortensaftenLayout({ udgave: 'onsdag', foto: 'F' }))).toContain('I MORGEN I DIN INDBAKKE');
    expect(tekst(mortensaftenLayout({ udgave: 'torsdag', foto: 'F' }))).toContain('Ugens brev');
    expect(tekst(mortensaftenLayout({ udgave: 'loerdag', foto: 'F' }))).toContain('Én lækker');
    expect(tekst(mortensaftenLayout({ udgave: 'soendag', foto: 'F' }))).toContain('Traditionerne');
    for (const u of ['onsdag', 'torsdag', 'loerdag', 'soendag']) {
      const t = tekst(mortensaftenLayout({ udgave: u, foto: 'F' }));
      expect(t).toContain('mortensaften.dk');
      expect(t).toContain('MORTENS AFTEN');
      expect(t).toContain('Cormorant');
    }
  });
  it('julepynt i december uden særskilt godkendelse (Morten 30/11-2026), ikke i november', () => {
    expect(variantFor('mortensaften', '2026-12-09', [], false).jul).toBe(true);
    expect(variantFor('mortensaften', '2026-11-25', [], false).jul).toBeUndefined();
  });
  it('tegnes i 1080 × 1920 med og uden foto', async () => {
    const st = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(st(await tegn('mortensaften', { udgave: 'onsdag', foto: null }))).toEqual([1080, 1920]);
    expect(st(await tegn('mortensaften', { udgave: 'soendag', foto: null, jul: true }))).toEqual([1080, 1920]);
  }, 60000);
});
