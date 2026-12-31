import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Platform } from 'react-native';
import { claimCircle, listCircles, recordCircleSource } from './src/lib/api';
import { markDayRead, takePushedDay, takeReminder } from './src/lib/pushed';
import { arrivalFrom, rememberArrival, takeArrival, webStore, withoutArrival } from './src/lib/source';
import { isConfigured } from './src/lib/config';
import type { Circle } from './src/lib/circle';
import { heardOutbox } from './src/lib/heard';
import { ensureSignedIn } from './src/lib/supabase';
import { CircleScreen, type Tab } from './src/screens/CircleScreen';
import { CirclesScreen } from './src/screens/CirclesScreen';
import { CreateCircleScreen } from './src/screens/CreateCircleScreen';
import { ImportScreen } from './src/screens/ImportScreen';
import { WeekScreen } from './src/screens/WeekScreen';
import { Body, Button, Page, Title } from './src/ui/kit';
import { OnField } from './src/ui/theme';
import { fields } from './src/ui/tokens';

type Screen =
  | { name: 'circles' }
  | { name: 'create' }
  | { name: 'circle'; circle: Circle; start?: Tab; postDay?: string }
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
  const [fontsReady] = useFonts({ Anton_400Regular, Inter_500Medium, Inter_700Bold });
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
      const reminded = takeReminder();
      const list = await listCircles();
      if (pushed) await markDayRead(list, pushed).catch(() => undefined);
      setCircles(list);
      const first = list.length === 1 ? list[0] : list.find((c) => c.id === reminded?.circleId);
      if (first) setScreen({ name: 'circle', circle: first, postDay: reminded?.day });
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
      <Page field="sun">
        <Title>Almost there</Title>
        <Body>Korda needs its backend settings. Copy athlete/.env.example to athlete/.env, fill it in, and restart.</Body>
      </Page>
    );
  } else if (state === 'loading' || !fontsReady) {
    body = <Page field="sun"><ActivityIndicator accessibilityLabel="Loading" color={fields.sun.ink} style={{ marginTop: 80 }} /></Page>;
  } else if (state === 'error') {
    body = (
      <Page field="sun">
        <Title>We couldn't reach Korda</Title>
        <Body>Check your connection and try again.</Body>
        <Button label="Try again" kind="main" onPress={load} />
      </Page>
    );
  } else if (screen.name === 'create' || circles.length === 0) {
    body = (
      <CreateCircleScreen
        first={circles.length === 0}
        claimFailed={claimFailed}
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
    body = <WeekScreen circle={circle} canCancel={!screen.fresh} onDone={() => setScreen({ name: 'circle', circle, start: screen.fresh ? 'circle' : 'trail' })}
      onImport={() => setScreen({ name: 'import', circle, fresh: screen.fresh })} />;
  } else if (screen.name === 'import') {
    const { circle, fresh } = screen;
    body = <ImportScreen circle={circle} onDone={() => setScreen({ name: 'circle', circle, start: fresh ? 'circle' : 'trail' })}
      onBack={() => setScreen(fresh ? { name: 'week', circle, fresh } : { name: 'circle', circle, start: 'trail' })} />;
  } else if (screen.name === 'circle') {
    const { circle } = screen;
    body = (
      <CircleScreen
        key={circle.id}
        circle={circle}
        start={screen.start}
        postDay={screen.postDay}
        onNew={() => setScreen({ name: 'create' })}
        onBack={circles.length > 1 ? () => setScreen({ name: 'circles' }) : null}
        onWeek={() => setScreen({ name: 'week', circle, fresh: false })}
        onImport={() => setScreen({ name: 'import', circle, fresh: false })}
        onChanged={(next) => {
          setCircles((all) => all.map((c) => (c.id === next.id ? next : c)));
          setScreen({ name: 'circle', circle: next, start: screen.start });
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
    <SafeAreaView style={{ flex: 1 }}>
      {claimFailed && circles.length > 0 ? (
        <OnField value="cream">
          <View style={{ backgroundColor: fields.cream.ground, padding: 16 }}>
            <Body>That private link didn't open a goal. It may have been cut short; try copying it again.</Body>
          </View>
        </OnField>
      ) : null}
      {body}
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}
