// /facebook/billede/<type>/<dato>.png: story-billedet til dagens story (podcast, benzin, el, mortensaften, el-nu, el-uge, to-kroner eller youtube).
// Offentligt, fordi Meta selv henter billedet. Indeholder kun oplysninger, der i forvejen er offentlige.

const { tegn, hentFoto } = require('../lib/facebook/billede');
const { miljoe, hentAfsnitMedBilleder, hentBenzin, hentEl, hentVideo } = require('../lib/facebook/kilder');
const plan = require('../lib/facebook/plan');
const elStories = require('../lib/facebook/el-stories');
const { hentElData } = require('../lib/facebook/kilder');

// Mortens aften-udgaven for dagen. Torsdagens »Ude nu« kun, når ugens brev ligger på mortensaften.dk;
// ellers (eller hvis siden ikke svarer) kommer lørdagsudgaven, så storyen aldrig påstår noget forkert.
async function maUdgave(dato, mortensaftenUrl, hent = fetch) {
  const udgave = plan.maUdgave(dato);
  if (udgave !== 'torsdag') return udgave;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await hent(`${mortensaftenUrl}/ugebreve/${plan.isoUge(dato)}`, { method: 'HEAD', signal: ctrl.signal, cache: 'no-store' }).finally(() => clearTimeout(t));
    return r && r.ok ? 'torsdag' : 'loerdag';
  } catch {
    return 'loerdag';
  }
}

function variantFor(type, dato, godkendt, udkast) {
  const ok = (navn) => udkast || godkendt.includes(navn);
  const v = {};
  if (plan.erJul(dato) && ['podcast', 'benzin', 'el', 'to-kroner'].includes(type) && ok('jul')) v.jul = true;
  // Mortens aften får julepynt i hele december (godkendt af Morten 30/11-2026).
  if (plan.erJul(dato) && type === 'mortensaften') v.jul = true;
  const dage = plan.dageTilToKroner(dato);
  if ((type === 'benzin' || type === 'el') && dage && ok('nedtaelling')) v.nedtaelling = { dage };
  return v;
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const type = String(q.type || '');
  const dato = String(q.dato || '');
  const format = q.format === 'jpg' ? 'jpg' : 'png';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dato) || !['podcast', 'benzin', 'el', 'mortensaften', 'el-nu', 'el-uge', 'to-kroner', 'youtube'].includes(type)) return res.status(404).send('Findes ikke');
  const cfg = miljoe();
  const nu = new Date();
  // Nye formater (nedtælling, jul, 2-kroners-storyen) bruges kun, når Morten har godkendt dem.
  // ?udkast=1 viser dem alligevel, så de kan ses på kladdesiden. Udkast kan vises op til 60 dage frem.
  const udkast = q.udkast === '1';
  const variant = variantFor(type, dato, cfg.godkendt, udkast);
  const maksDage = udkast ? 60 : 7;

  try {
    let png;
    if (type === 'podcast') {
      const a = (await hentAfsnitMedBilleder())[0];
      png = await tegn('podcast', { foto: await hentFoto(a.billede), gaest: a.gaest, emne: a.emne, ...variant }, format);
    } else if (type === 'youtube') {
      // Altid den nyeste video. Til kladdesiden (?udkast=1) vises den nyeste, også hvis den er over 7 dage gammel.
      const idag = plan.kbh(nu).dato;
      const dage = (Date.parse(`${dato}T00:00:00Z`) - Date.parse(`${idag}T00:00:00Z`)) / 86400000;
      if (dage < 0 || dage > maksDage) return res.status(404).send('Kun den nyeste video');
      const v = await hentVideo(cfg, nu, { ignorerAlder: udkast });
      if (!v) return res.status(503).send('Ingen ny video fra YouTube');
      const foto = (await hentFoto(v.billede)) || (await hentFoto(v.billedeReserve));
      png = await tegn('youtube', { foto, titel: v.titel, ...variant }, format);
    } else if (type === 'to-kroner') {
      if (dato !== plan.TO_KRONER_DATO && !udkast) return res.status(404).send('Findes ikke');
      png = await tegn('to-kroner', { ...variant }, format);
    } else if (type === 'benzin') {
      // Priserne er altid dagens. En kommende dag (op til en uge frem) vises som udkast med den dags foto.
      const idag = plan.kbh(nu).dato;
      const dage = (Date.parse(`${dato}T00:00:00Z`) - Date.parse(`${idag}T00:00:00Z`)) / 86400000;
      if (dage < 0 || dage > maksDage) return res.status(404).send('Kun dagens priser');
      const tal = await hentBenzin(cfg, nu);
      if (!tal) return res.status(503).send('Ingen priser fra DFpriser');
      png = await tegn('benzin', { benzin: tal.benzin, diesel: tal.diesel, dato, ...variant }, format);
    } else if (type === 'el') {
      // Som benzin: altid dagens tal, en kommende lørdag vises som udkast.
      const idag = plan.kbh(nu).dato;
      const dage = (Date.parse(`${dato}T00:00:00Z`) - Date.parse(`${idag}T00:00:00Z`)) / 86400000;
      if (dage < 0 || dage > maksDage) return res.status(404).send('Kun dagens priser');
      const tal = await hentEl(cfg, nu);
      if (!tal) return res.status(503).send('Ingen elpriser fra DFelpriser');
      png = await tegn('el', { ...tal, dato, ...variant }, format);
    } else if (type === 'el-nu' || type === 'el-uge') {
      // Altid dagens tal. En kommende dag (op til en uge frem) vises som udkast på kladdesiden.
      const idag = plan.kbh(nu).dato;
      const dage = (Date.parse(`${dato}T00:00:00Z`) - Date.parse(`${idag}T00:00:00Z`)) / 86400000;
      if (dage < 0 || dage > 7) return res.status(404).send('Kun dagens priser');
      const d = await hentElData(cfg, nu);
      if (!d) return res.status(503).send('Ingen elpriser fra DFelpriser');
      if (type === 'el-nu') {
        if (!d.idag || !d.idag.DK2 || !d.idag.DK2.billigste) return res.status(503).send('Ingen periode i dag');
        png = await tegn('el-nu', elStories.nuIndhold(d), format);
      } else {
        // Søndag Vestdanmark, ellers Østdanmark (onsdag).
        const omr = new Date(`${dato}T12:00:00Z`).getUTCDay() === 0 ? 'DK1' : 'DK2';
        if (!d.uge || !d.uge[omr] || d.uge[omr].gnsForskelOere == null) return res.status(503).send('Ingen ugetal');
        png = await tegn('el-uge', elStories.ugeIndhold(d, omr), format);
      }
    } else {
      const udgave = await maUdgave(dato, cfg.mortensaftenUrl);
      png = await tegn('mortensaften', { udgave, ...variant }, format);
    }
    res.setHeader('Content-Type', format === 'jpg' ? 'image/jpeg' : 'image/png');
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=600');
    return res.status(200).send(png);
  } catch (e) {
    console.error('[facebook-billede]', e && e.message);
    return res.status(503).send('Billedet kunne ikke laves');
  }
};

module.exports.variantFor = variantFor;
module.exports.maUdgave = maUdgave;
