import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_400Regular } from '@expo-google-fonts/bricolage-grotesque/400Regular';
import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Platform } from 'react-native';
import { claimCircle, listCircles, recordCircleSource } from './src/lib/api';
import { markDayRead, takePushedDay } from './src/lib/pushed';
import { arrivalFrom, rememberArrival, takeArrival, webStore, withoutArrival } from './src/lib/source';
import { isConfigured } from './src/lib/config';
import type { Circle } from './src/lib/circle';
import { heardOutbox } from './src/lib/heard';
import { ensureSignedIn } from './src/lib/supabase';
import { CircleScreen } from './src/screens/CircleScreen';
import { CirclesScreen } from './src/screens/CirclesScreen';
import { CreateCircleScreen } from './src/screens/CreateCircleScreen';
import { ImportScreen } from './src/screens/ImportScreen';
import { WeekScreen } from './src/screens/WeekScreen';
import { Body, Button, Title } from './src/ui/kit';
import { fonts, useTheme } from './src/ui/theme';

type Screen =
  | { name: 'circles' }
  | { name: 'create' }
  | { name: 'circle'; circle: Circle }
  | { name: 'week'; circle: Circle; fresh: boolean }
  | { name: 'import'; circle: Circle; fresh: boolean };

/** On the web: the home-screen manifest and icon (for the morning message on iPhones). */
function addWebAppLinks() {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.querySelector('link[rel=manifest]')) return;
  for (const [rel, href] of [['manifest', 'manifest.json'], ['apple-touch-icon', 'icon-192.png']]) {
    const l = document.createElement('link');
    l.rel = rel; l.href = href;
    document.head.appendChild(l);
  }
  const m = document.createElement('meta');
  m.name = 'apple-mobile-web-app-capable'; m.content = 'yes';
  document.head.appendChild(m);
  // iPhone Safari centres a date field's value and adds its own padding; line it up with the other fields.
  const st = document.createElement('style');
  st.textContent = 'input[type=date]::-webkit-date-and-time-value{text-align:left;margin:0}input[type=date]::-webkit-datetime-edit{padding:0}';
  document.head.appendChild(st);
}

/** "Your own link" (?own=<token>): bring that goal to this browser, then tidy the address. */
async function claimFromLink(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  const own = url.searchParams.get('own');
  if (!own) return false;
  url.searchParams.delete('own');
  window.history.replaceState(null, '', url.toString());
  try { await claimCircle(own); return true; } catch { return false; }
}

/** ?from=…&ref=… (013): remember what brought this athlete here, then tidy the address. */
function noteArrival() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const a = arrivalFrom(window.location.href);
  if (!a) return;
  rememberArrival(webStore(), a);
  window.history.replaceState(null, '', withoutArrival(window.location.href));
}

/** The sender page on the same site says "This is your circle" to the athlete (013). */
function rememberOwnLinks(circles: Circle[]) {
  webStore().set('nopa.mine', JSON.stringify(circles.map((c) => c.share_token)));
}

export default function App() {
  const t = useTheme();
  const [fontsReady] = useFonts({ BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_800ExtraBold });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [circles, setCircles] = useState<Circle[]>([]);
  const [screen, setScreen] = useState<Screen>({ name: 'circles' });
  const [claimFailed, setClaimFailed] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      addWebAppLinks();
      noteArrival();
      await ensureSignedIn();
      const hadLink = Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('own=');
      if (hadLink && !(await claimFromLink())) setClaimFailed(true);
      void heardOutbox.flush(); // anything opened last time without signal
      const pushed = takePushedDay();
      const list = await listCircles();
      if (pushed) await markDayRead(list, pushed).catch(() => undefined);
      setCircles(list);
      if (list.length === 1) setScreen({ name: 'circle', circle: list[0] });
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => { if (isConfigured) void load(); }, [load]);
  useEffect(() => { if (state === 'ready') rememberOwnLinks(circles); }, [circles, state]);

  let body;
  if (!isConfigured) {
    body = (
      <View style={{ gap: 12 }}>
        <Title>Almost there</Title>
        <Body soft>Korda needs its backend settings. Copy athlete/.env.example to athlete/.env, fill it in, and restart.</Body>
      </View>
    );
  } else if (state === 'loading' || !fontsReady) {
    body = <ActivityIndicator accessibilityLabel="Loading" color={t.ink} style={{ marginTop: 80 }} />;
  } else if (state === 'error') {
    body = (
      <View style={{ gap: 12 }}>
        <Title>We couldn't reach Korda</Title>
        <Body soft>Check your connection and try again.</Body>
        <Button label="Try again" onPress={load} />
      </View>
    );
  } else if (screen.name === 'create' || circles.length === 0) {
    body = (
      <CreateCircleScreen
        first={circles.length === 0}
        onCancel={() => setScreen({ name: 'circles' })}
        onCreated={(circle) => {
          const arrival = takeArrival(webStore());
          void recordCircleSource(circle.id, arrival.source, arrival.ref);
          const all = [...circles, circle].sort((a, b) => a.finish_date.localeCompare(b.finish_date));
          setCircles(all);
          setScreen({ name: 'week', circle, fresh: true });
        }}
      />
    );
  } else if (screen.name === 'week') {
    const { circle } = screen;
    body = <WeekScreen circle={circle} canCancel={!screen.fresh} onDone={() => setScreen({ name: 'circle', circle })}
      onImport={() => setScreen({ name: 'import', circle, fresh: screen.fresh })} />;
  } else if (screen.name === 'import') {
    const { circle, fresh } = screen;
    body = <ImportScreen circle={circle} onDone={() => setScreen({ name: 'circle', circle })}
      onBack={() => setScreen(fresh ? { name: 'week', circle, fresh } : { name: 'circle', circle })} />;
  } else if (screen.name === 'circle') {
    const { circle } = screen;
    body = (
      <CircleScreen
        key={circle.id}
        circle={circle}
        onBack={circles.length > 1 ? () => setScreen({ name: 'circles' }) : null}
        onWeek={() => setScreen({ name: 'week', circle, fresh: false })}
        onImport={() => setScreen({ name: 'import', circle, fresh: false })}
        onChanged={(next) => {
          setCircles((all) => all.map((c) => (c.id === next.id ? next : c)));
          setScreen({ name: 'circle', circle: next });
        }}
        onDeleted={() => {
          const rest = circles.filter((c) => c.id !== circle.id);
          setCircles(rest);
          setScreen(rest.length === 1 ? { name: 'circle', circle: rest[0] } : { name: 'circles' });
        }}
      />
    );
  } else {
    body = <CirclesScreen circles={circles} onOpen={(circle) => setScreen({ name: 'circle', circle })} onNew={() => setScreen({ name: 'create' })} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.ground }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 24, paddingBottom: 56, maxWidth: 444, width: '100%', alignSelf: 'center', gap: 28 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ fontFamily: fontsReady ? fonts.display : undefined, fontSize: 30, letterSpacing: -0.9, color: t.ink }}>korda</Text>
          {state === 'ready' && screen.name === 'circle' && circles.length > 0 ? (
            <Button label="another goal" kind="text" onPress={() => setScreen({ name: 'create' })} style={{ minHeight: 30 }} />
          ) : null}
        </View>
        {claimFailed ? <Body soft>That private link didn't open a goal. It may have been cut short; try copying it again.</Body> : null}
        {body}
      </ScrollView>
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}
