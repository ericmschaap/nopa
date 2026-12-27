import { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { colourIndex, initials } from '../lib/avatar';
import type { Sport } from '../lib/words';
import { scenes } from './scenes';
import { fonts } from './theme';
import { avatar, fields, palette, places } from './tokens';

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const sportOf = (s: string | null | undefined): Sport => (s && s in scenes ? (s as Sport) : 'other');

/** The place this sport trains in (design/scenes.mjs), with the people who are there as initials. */
export function Place(props: { sport: string; people?: string[] }) {
  const sport = sportOf(props.sport);
  const people = props.people ?? [];
  const key = people.join('\n');
  const drawing = useMemo(() => {
    const { art, spots } = scenes[sport];
    const dots = people.slice(0, spots.length).map((name, i) => {
      const [x, y] = spots[i], [bg, fg] = avatar[colourIndex(name, avatar.length)];
      const rest = people.length - spots.length;
      const text = i === spots.length - 1 && rest > 0 ? `+${rest + 1}` : initials(name);
      return `<circle cx="${x}" cy="${y}" r="15" fill="${bg}" stroke="${palette.ink}" stroke-width="2"/>`
        + `<text x="${x}" y="${y + 5}" text-anchor="middle" font-family="${fonts.strong}" font-size="${text.length > 1 ? 12 : 15}" fill="${fg}">${xml(text)}</text>`;
    });
    // The bottom of the drawing sits under the curve, so leave room for it. Track and pool float
    // on the field; the others stand on the ground.
    const align = sport === 'run' || sport === 'swim' ? 'xMidYMid' : 'xMidYMax';
    return `<svg viewBox="0 0 390 364" width="100%" height="100%" preserveAspectRatio="${align} meet">${art}${dots.join('')}</svg>`;
  }, [sport, key]);
  return (
    <View testID="place" accessibilityRole="image" accessibilityLabel={people.length ? `${scenes[sport].label}. With you: ${people.join(', ')}` : scenes[sport].label}
      style={{ flex: 1, minHeight: 140, overflow: 'hidden' }}>
      <SvgXml xml={drawing} width="100%" height="100%" style={{ position: 'absolute', overflow: 'visible' }} />
    </View>
  );
}

/** The curved top of the field under a place. */
export function Arch(props: { sport: string }) {
  const { ground } = fields[places[sportOf(props.sport)].bottom];
  return (
    <View style={{ height: 30, marginTop: -30, marginBottom: -1, zIndex: 1 }}>
      <SvgXml width="100%" height={30} xml={`<svg viewBox="0 0 390 30" preserveAspectRatio="none"><path d="M0,30 Q195,-28 390,30 Z" fill="${ground}"/></svg>`} />
    </View>
  );
}
