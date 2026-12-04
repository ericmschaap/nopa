import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_400Regular } from '@expo-google-fonts/bricolage-grotesque/400Regular';
import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Platform } from 'react-native';
import { claimCorner, listCorners, recordCircleSource } from './src/lib/api';
import { arrivalFrom, rememberArrival, takeArrival, webStore, withoutArrival } from './src/lib/source';
import { isConfigured } from './src/lib/config';
import type { Corner } from './src/lib/corner';
import { heardOutbox } from './src/lib/heard';
import { ensureSignedIn } from './src/lib/supabase';
import { CornerScreen } from './src/screens/CornerScreen';
import { CornersScreen } from './src/screens/CornersScreen';
import { CreateCornerScreen } from './src/screens/CreateCornerScreen';
import { ImportScreen } from './src/screens/ImportScreen';
import { WeekScreen } from './src/screens/WeekScreen';
import { Body, Button, Title } from './src/ui/kit';
import { fonts, useTheme } from './src/ui/theme';

type Screen =
  | { name: 'corners' }
  | { name: 'create' }
  | { name: 'corner'; corner: Corner }
  | { name: 'week'; corner: Corner; fresh: boolean }
  | { name: 'import'; corner: Corner; fresh: boolean };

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
  try { await claimCorner(own); return true; } catch { return false; }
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
function rememberOwnLinks(corners: Corner[]) {
  webStore().set('nopa.mine', JSON.stringify(corners.map((c) => c.share_token)));
}

export default function App() {
  const t = useTheme();
  const [fontsReady] = useFonts({ BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_800ExtraBold });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [corners, setCorners] = useState<Corner[]>([]);
  const [screen, setScreen] = useState<Screen>({ name: 'corners' });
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
      const list = await listCorners();
      setCorners(list);
      if (list.length === 1) setScreen({ name: 'corner', corner: list[0] });
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => { if (isConfigured) void load(); }, [load]);
  useEffect(() => { if (state === 'ready') rememberOwnLinks(corners); }, [corners, state]);

  let body;
  if (!isConfigured) {
    body = (
      <View style={{ gap: 12 }}>
        <Title>Almost there</Title>
        <Body soft>Nopa needs its backend settings. Copy athlete/.env.example to athlete/.env, fill it in, and restart.</Body>
      </View>
    );
  } else if (state === 'loading' || !fontsReady) {
    body = <ActivityIndicator accessibilityLabel="Loading" color={t.ink} style={{ marginTop: 80 }} />;
  } else if (state === 'error') {
    body = (
      <View style={{ gap: 12 }}>
        <Title>We couldn't reach Nopa</Title>
        <Body soft>Check your connection and try again.</Body>
        <Button label="Try again" onPress={load} />
      </View>
    );
  } else if (screen.name === 'create' || corners.length === 0) {
    body = (
      <CreateCornerScreen
        first={corners.length === 0}
        onCancel={() => setScreen({ name: 'corners' })}
        onCreated={(corner) => {
          const arrival = takeArrival(webStore());
          void recordCircleSource(corner.id, arrival.source, arrival.ref);
          const all = [...corners, corner].sort((a, b) => a.finish_date.localeCompare(b.finish_date));
          setCorners(all);
          setScreen({ name: 'week', corner, fresh: true });
        }}
      />
    );
  } else if (screen.name === 'week') {
    const { corner } = screen;
    body = <WeekScreen corner={corner} canCancel={!screen.fresh} onDone={() => setScreen({ name: 'corner', corner })}
      onImport={() => setScreen({ name: 'import', corner, fresh: screen.fresh })} />;
  } else if (screen.name === 'import') {
    const { corner, fresh } = screen;
    body = <ImportScreen corner={corner} onDone={() => setScreen({ name: 'corner', corner })}
      onBack={() => setScreen(fresh ? { name: 'week', corner, fresh } : { name: 'corner', corner })} />;
  } else if (screen.name === 'corner') {
    const { corner } = screen;
    body = (
      <CornerScreen
        key={corner.id}
        corner={corner}
        onBack={corners.length > 1 ? () => setScreen({ name: 'corners' }) : null}
        onWeek={() => setScreen({ name: 'week', corner, fresh: false })}
        onImport={() => setScreen({ name: 'import', corner, fresh: false })}
        onChanged={(next) => {
          setCorners((all) => all.map((c) => (c.id === next.id ? next : c)));
          setScreen({ name: 'corner', corner: next });
        }}
        onDeleted={() => {
          const rest = corners.filter((c) => c.id !== corner.id);
          setCorners(rest);
          setScreen(rest.length === 1 ? { name: 'corner', corner: rest[0] } : { name: 'corners' });
        }}
      />
    );
  } else {
    body = <CornersScreen corners={corners} onOpen={(corner) => setScreen({ name: 'corner', corner })} onNew={() => setScreen({ name: 'create' })} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.ground }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 24, paddingBottom: 56, maxWidth: 444, width: '100%', alignSelf: 'center', gap: 28 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ fontFamily: fontsReady ? fonts.display : undefined, fontSize: 30, letterSpacing: -0.9, color: t.ink }}>nopa</Text>
          {state === 'ready' && screen.name === 'corner' && corners.length > 0 ? (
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
