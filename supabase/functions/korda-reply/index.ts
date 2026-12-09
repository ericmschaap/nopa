// korda-reply: a sender's browser asks for the athlete's voice reply to its message.
// It sends the token only that browser holds; the answer is a link that works for 10 minutes.
// Uses the service role key (provided to edge functions by Supabase); no other secrets.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: cors });
  let token = '';
  try { token = String((await req.json()).token ?? ''); } catch { /* empty */ }
  if (!/^[0-9a-f]{64}$/.test(token)) return Response.json({ url: null }, { headers: cors });
  const { data: path, error } = await db.rpc('reply_audio_for_sender', { p_delete_token: token });
  if (error) return new Response('error', { status: 500, headers: cors });
  if (!path) return Response.json({ url: null }, { headers: cors });
  const { data, error: signError } = await db.storage.from('notes').createSignedUrl(path as string, 600);
  if (signError) return new Response('error', { status: 500, headers: cors });
  return Response.json({ url: data.signedUrl }, { headers: cors });
});
