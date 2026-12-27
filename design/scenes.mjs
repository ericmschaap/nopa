// The place each sport trains in, drawn as flat shapes: a track, a pool, a loaded bar, a mountain,
// a road. One small figure stands in it. `spots` is where the people in the circle go.
// `npm run tokens` writes these into the app and the supporter page.
// Every drawing is 390 x 330 and may run past the sides, so it fills a wide screen too.
// Rule (#51): never blue, yellow, black, green and red together in one picture, and no rings.
import { palette as c } from './tokens.mjs';

const skin = { dark: '#8C4A2F', mid: '#C98256', light: '#E8A27C' };
const at = (x, y, s, body) => `<g transform="translate(${x},${y}) scale(${s})">${body}</g>`;
const limb = (points, w, fill) => `<polyline points="${points}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`;

/* ---------- figures: flat, faceless, small ---------- */
const runner = [
  limb('168,92 118,112 88,150', 17, skin.dark),
  limb('150,182 104,232 40,238', 27, skin.dark),
  poly('40,226 8,234 6,254 44,252', c.white),
  poly('150,70 196,78 176,190 128,184', c.cobalt),
  limb('162,200 226,222 206,292', 29, skin.dark),
  poly('128,170 178,176 200,226 150,234 118,214', c.ink),
  poly('194,284 218,288 248,306 246,318 192,314', c.white),
  limb('176,74 186,48', 18, skin.dark),
  `<circle cx="192" cy="38" r="22" fill="${skin.dark}"/><path d="M170,38 A22,22 0 0 1 210,24 L194,34 Z" fill="${c.ink}"/><circle cx="162" cy="26" r="12" fill="${c.ink}"/>`,
  limb('184,92 230,124 262,92', 17, skin.dark),
].join('');

const swimmer = [
  limb('120,120 96,60 110,6', 17, skin.light),
  limb('160,124 196,170 204,226', 17, skin.light),
  limb('128,226 120,290 128,344', 21, skin.light),
  limb('152,226 166,288 158,344', 21, skin.light),
  poly('114,108 166,108 160,240 120,240', c.tomato),
  `<circle cx="140" cy="88" r="22" fill="${c.ink}"/>`,
].join('');

const lifter = [
  limb('118,196 112,268 110,330', 34, skin.mid), limb('162,196 168,268 170,330', 34, skin.mid),
  poly('90,324 128,324 128,346 82,346', c.ink), poly('152,324 190,324 198,346 152,346', c.ink),
  poly('96,70 184,70 170,206 110,206', c.white),
  poly('104,180 176,180 186,240 142,232 94,240', c.ink),
  limb('140,72 140,52', 20, skin.mid),
  `<circle cx="140" cy="36" r="23" fill="${skin.mid}"/><path d="M117,36 A23,23 0 0 1 163,36 L156,28 L124,28 Z" fill="${c.ink}"/>`,
  limb('96,82 80,150 84,214', 20, skin.mid), limb('184,82 200,150 196,214', 20, skin.mid),
].join('');

const climber = [
  limb('150,196 110,246 128,318', 30, c.ink),
  poly('116,312 142,314 148,336 102,336', c.white),
  limb('166,96 120,120 96,160', 17, skin.dark),
  poly('150,80 200,90 190,204 138,198', c.pink),
  poly('196,90 230,104 226,180 192,182', c.cobalt),
  limb('172,198 226,216 236,282', 30, c.ink),
  poly('224,276 248,278 270,294 268,304 222,302', c.white),
  limb('178,84 186,62', 18, skin.dark),
  `<circle cx="192" cy="46" r="21" fill="${skin.dark}"/><path d="M171,46 A21,21 0 0 1 213,42 L200,36 L176,38 Z" fill="${c.ink}"/>`,
  limb('186,98 232,70 252,14', 17, skin.dark),
].join('');

/* ---------- places ---------- */
const oval = (inset, extra) => {
  const h = 306 - inset * 2;
  return `<rect x="${20 + inset}" y="${12 + inset}" width="${350 - inset * 2}" height="${h}" rx="${h / 2}" ${extra}/>`;
};
const track = [
  oval(0, `fill="${c.tomato}"`),
  oval(26, `fill="none" stroke="${c.white}" stroke-width="2.5"`),
  oval(52, `fill="none" stroke="${c.white}" stroke-width="2.5"`),
  oval(78, `fill="${c.sun}" stroke="${c.white}" stroke-width="2.5"`),
  `<line x1="236" y1="240" x2="236" y2="318" stroke="${c.white}" stroke-width="5"/>`,
  at(148, 198, 0.33, runner),
].join('');

const lanes = 5, top = 24, laneH = 54;
const pool = [
  `<rect x="14" y="10" width="362" height="${lanes * laneH + 28}" rx="20" fill="${c.white}"/>`,
  `<rect x="28" y="${top}" width="334" height="${lanes * laneH}" fill="${c.aqua}"/>`,
  ...Array.from({ length: lanes }, (_, i) => {
    const y = top + laneH * (i + 0.5);
    return `<path d="M52,${y} H338 M52,${y - 8} V${y + 8} M338,${y - 8} V${y + 8}" stroke="${c.cobalt}" stroke-width="4" fill="none" opacity=".55"/>`;
  }),
  ...Array.from({ length: lanes - 1 }, (_, i) => {
    const y = top + laneH * (i + 1);
    return `<line x1="28" y1="${y}" x2="362" y2="${y}" stroke="${c.white}" stroke-width="5"/>`;
  }),
  // The swimmer, on their side of the pool, heading right in the middle lane.
  `<g transform="translate(246,${top + laneH * 2.5}) rotate(90) scale(0.27) translate(-140,-20)">${swimmer}</g>`,
].join('');

const plate = (x, h, fill) => `<rect x="${x}" y="${206 - h / 2}" width="26" height="${h}" rx="8" fill="${fill}"/>`;
const bar = [
  `<rect x="-400" y="270" width="1190" height="300" fill="${c.pink}"/>`,
  at(133, 134, 0.44, lifter),
  `<rect x="20" y="201" width="350" height="10" rx="5" fill="${c.ink}"/>`,
  `<circle cx="170" cy="206" r="6" fill="${skin.mid}"/><circle cx="219" cy="206" r="6" fill="${skin.mid}"/>`,
  plate(42, 172, c.tomato), plate(74, 132, c.cobalt), plate(106, 92, c.white),
  plate(322, 172, c.tomato), plate(290, 132, c.cobalt), plate(258, 92, c.white),
].join('');

const mountain = [
  `<circle cx="318" cy="70" r="42" fill="${c.cream}"/>`,
  poly('-420,600 -160,170 -40,330 95,120 330,600', c.aqua),
  poly('240,600 420,190 560,330 700,200 900,600', c.aqua),
  poly('-60,600 200,24 460,600', c.pine),
  poly('200,24 165,102 186,90 202,112 220,86 236,104', c.white),
  `<polyline points="84,312 176,284 122,238 214,204 172,158 208,126 200,96" fill="none" stroke="${c.white}" stroke-width="4" stroke-dasharray="1 10" stroke-linecap="round"/>`,
  at(196, 150, 0.26, climber),
].join('');

const road = [
  `<circle cx="195" cy="150" r="96" fill="${c.tomato}"/>`,
  `<path d="M-420,170 Q-60,96 195,150 T820,150 V600 H-420 Z" fill="${c.cream}"/>`,
  `<path d="M-420,250 Q40,170 330,262 T820,250 V600 H-420 Z" fill="${c.pink}"/>`,
  `<path d="M96,420 C96,300 330,330 300,250 C280,200 150,220 176,176 C184,160 200,156 206,150" fill="none" stroke="${c.white}" stroke-width="22" stroke-linecap="round"/>`,
  `<path d="M206,150 V84" stroke="${c.ink}" stroke-width="5" stroke-linecap="round"/>`,
  poly('208,84 252,98 208,114', c.cobalt),
].join('');

export const scenes = {
  run: { label: 'A running track', art: track, spots: [[74, 100], [316, 92], [196, 38], [330, 206], [62, 218], [120, 282], [290, 282]] },
  swim: { label: 'A swimming pool', art: pool, spots: [[110, 51], [290, 105], [92, 159], [300, 267], [150, 213], [212, 105], [200, 267]] },
  lift: { label: 'A lifter at a loaded bar', art: bar, spots: [[55, 102], [335, 102], [87, 122], [303, 122], [119, 142], [271, 142], [195, 116]] },
  climb: { label: 'A mountain with a path to the top', art: mountain, spots: [[84, 312], [176, 284], [122, 238], [172, 158], [208, 126], [262, 268], [292, 306]] },
  other: { label: 'A road to a flag', art: road, spots: [[176, 186], [250, 219], [302, 262], [262, 304], [196, 310], [70, 214], [346, 200]] },
};
