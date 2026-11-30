import { describe, it, expect } from 'vitest';
import { hentFoto, youtubeLayout, podcastLayout } from '../lib/facebook/billede.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ');
const svar = (buf, type) => async () => ({ ok: true, headers: { get: () => type }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) });

describe('fotos til stories', () => {
  it('Spreakers billeder (image/jpg) bruges – før blev storyen lagt op uden billede', async () => {
    const d = await hentFoto('https://x/a.jpg', svar(JPEG, 'image/jpg'));
    expect(d).toMatch(/^data:image\/jpeg;base64,/);
  });
  it('billedets type afgøres af selve filen, ikke af serverens påstand', async () => {
    expect(await hentFoto('https://x/a', svar(JPEG, 'binary/octet-stream'))).toMatch(/^data:image\/jpeg;base64,/);
    expect(await hentFoto('https://x/a', svar(PNG, 'application/octet-stream'))).toMatch(/^data:image\/png;base64,/);
  });
  it('formater, der ikke kan tegnes, afvises stadig', async () => {
    expect(await hentFoto('https://x/a.webp', svar(WEBP, 'image/webp'))).toBeNull();
    expect(await hentFoto('https://x/a', async () => ({ ok: false }))).toBeNull();
    expect(await hentFoto(null)).toBeNull();
  });
});

const tekst = (node) => JSON.stringify(node);
const fotoer = (node, foto) => tekst(node).split(foto).length - 1;

describe('YouTube-storyen bygges som podcast-storyen', () => {
  it('samme opbygning: sløret baggrund og hele billedet, guldmærke, kanalnavn, titel og adresse', () => {
    const y = youtubeLayout({ foto: 'data:FOTO', titel: 'Stjæler biler i Vice City' });
    const pod = podcastLayout({ foto: 'data:FOTO', emne: 'Pia Kjærsgaard' });
    expect(fotoer(y, 'data:FOTO')).toBe(fotoer(pod, 'data:FOTO'));
    expect(tekst(y)).toContain('NY VIDEO');
    expect(tekst(y)).toContain('Stjæler biler i Vice City');
    expect(tekst(y)).toContain('youtube.com/@MrMesserschmidt');
    expect(tekst(y)).toContain('ABONNER PÅ KANALEN');
    expect(tekst(y)).toContain('FØLG MIG PÅ YOUTUBE');
    expect(tekst(y)).toContain('blur(36px)');
  });
  it('kan tegnes uden billede og med lang titel', () => {
    expect(() => youtubeLayout({ foto: null, titel: 'Jeg snakker Europæisk Toppolitik med Marine Le Pen og mange flere' })).not.toThrow();
  });
});
