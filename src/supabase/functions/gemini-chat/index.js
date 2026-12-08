/**
 * Supabase Edge Function: gemini-chat
 * Official @google/genai real-time SSE streaming endpoint for Bantay Ibon.
 */
import { GoogleGenAI } from 'npm:@google/genai';
import { createClient } from 'npm:@supabase/supabase-js';

const MODEL = 'gemini-3.1-flash-lite';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

  if (!apiKey || !supabaseUrl || !supabaseAnonKey) {
    return new Response(JSON.stringify({ error: 'Server AI configuration is incomplete.' }), {
      status: 503,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    auth: { persistSession: false },
  });

  let user = null;
  if (token) {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session.' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }
    user = data.user;
  }

  const body = await req.json().catch(() => ({}));
  const cleanMessage = String(body.message || '').trim();
  const conversationId = body.conversationId || null;
  const speciesId = body.speciesId || null;
  const journalEntryId = body.journalEntryId || null;
  const attachment = body.attachment || null;

  if (!cleanMessage && !attachment) {
    return new Response(JSON.stringify({ error: 'Message is required.' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (!user && (attachment || conversationId || journalEntryId)) {
    return new Response(JSON.stringify({ error: 'Sign in required for attachments and saved history.' }), {
      status: 401,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  let activeConvId = conversationId;
  if (user) {
    if (activeConvId) {
      const { data: conv } = await supabase
        .from('ai_conversations')
        .select('id')
        .eq('id', activeConvId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (!conv) {
        return new Response(JSON.stringify({ error: 'Unauthorized conversation.' }), {
          status: 403,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    } else {
      const { data: created } = await supabase
        .from('ai_conversations')
        .insert({
          user_id: user.id,
          title: cleanMessage.slice(0, 72) || 'Bird Conversation',
          context_type: body.contextType || 'general',
          species_id: speciesId || null,
          journal_entry_id: journalEntryId || null,
        })
        .select('id')
        .single();
      activeConvId = created?.id || null;
    }

    if (activeConvId) {
      await supabase.from('ai_messages').insert({
        conversation_id: activeConvId,
        user_id: user.id,
        role: 'user',
        content: cleanMessage,
        attachment_path: attachment?.path || null,
        attachment_type: attachment?.type || null,
        attachment_name: attachment?.name || null,
      });
    }
  }

  const { data: matchedSpecies } = await supabase
    .from('species')
    .select('id, common_name, scientific_name, conservation_status, habitat, threats')
    .eq('is_published', true)
    .limit(5);

  const ai = new GoogleGenAI({ apiKey });
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, payload) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
      };

      let accumulated = '';
      try {
        if (activeConvId) {
          send('meta', { conversationId: activeConvId, groundedCount: matchedSpecies?.length || 0 });
        }

        const responseStream = await ai.models.generateContentStream({
          model: MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Bantay Ibon Published Species Context: ${JSON.stringify(matchedSpecies || [])}\n\nQuestion: ${cleanMessage}`,
                },
              ],
            },
          ],
          config: {
            thinkingConfig: { thinkingLevel: 'MINIMAL' },
            audioTranscriptionConfig: {},
          },
        });

        for await (const res of responseStream) {
          const parts = res.candidates?.[0]?.content?.parts;
          if (!parts) continue;
          for (const part of parts) {
            if (part.text !== undefined) {
              accumulated += part.text;
              send('token', { text: part.text });
            }
          }
        }

        if (user && activeConvId && accumulated) {
          await supabase.from('ai_messages').insert({
            conversation_id: activeConvId,
            user_id: user.id,
            role: 'assistant',
            content: accumulated,
          });
        }
        send('done', { conversationId: activeConvId });
      } catch {
        send('error', { message: 'Unable to generate an AI response right now.' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});
