// Plays one voice message on request (phase 1). No ducking, no background tricks: the athlete
// is looking at the screen and tapped play.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { signedAudioUrls } from './api';

export type Clip = { done: Promise<'finished' | 'stopped' | 'failed'>; stop: () => void };

export async function playClip(audioPath: string, durationMs: number): Promise<Clip> {
  const [url] = await signedAudioUrls([audioPath]);
  try { await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'duckOthers' }); } catch { /* web */ }
  const player: AudioPlayer = createAudioPlayer({ uri: url });
  let settle: (r: 'finished' | 'stopped' | 'failed') => void = () => {};
  const done = new Promise<'finished' | 'stopped' | 'failed'>((resolve) => {
    let over = false;
    const guard = setTimeout(() => settle('failed'), durationMs + 15_000);
    settle = (r) => {
      if (over) return;
      over = true;
      clearTimeout(guard);
      sub.remove();
      try { player.pause(); player.remove(); } catch { /* already gone */ }
      resolve(r);
    };
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) settle('finished');
      else if (status.error) settle('failed');
    });
  });
  player.play();
  return { done, stop: () => settle('stopped') };
}
