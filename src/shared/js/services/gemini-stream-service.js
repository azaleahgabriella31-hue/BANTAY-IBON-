import { getSession } from '../auth/auth-service.js';
import { parseSseChunk } from '../utils/pure-logic.js';

/**
 * Genuine SSE streaming service communicating with the secure backend Gemini endpoint.
 * Uses TextDecoder, buffered SSE framing, and AbortController cancellation.
 */
export async function streamGeminiChat({
  message,
  conversationId = null,
  contextType = 'general',
  speciesId = null,
  journalEntryId = null,
  attachment = null,
  guestHistory = [],
  retry = false,
  signal,
  onMeta,
  onToken,
  onDone,
  onError,
}) {
  const session = await getSession().catch(() => null);
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  let response;
  try {
    response = await fetch('/api/gemini-chat', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        message,
        conversationId,
        contextType,
        speciesId,
        journalEntryId,
        attachment,
        guestHistory: session?.access_token ? [] : guestHistory.slice(-8),
        retry: Boolean(retry),
      }),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { aborted: true };
    }
    throw new Error('Network error while connecting to Birdie. Please check your connection.');
  }

  if (!response.ok) {
    let errMessage = 'Unable to generate an AI response right now. Please try again.';
    try {
      const errJson = await response.json();
      if (errJson?.error) errMessage = errJson.error;
    } catch {
      // keep default message
    }
    throw new Error(errMessage);
  }

  if (!response.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let completed = false;
  let finalMeta = {};

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      const chunkText = decoder.decode(value, { stream: true });
      const parsed = parseSseChunk(buffer, chunkText);
      buffer = parsed.remainder;

      for (const evt of parsed.events) {
        if (evt.event === 'meta') {
          finalMeta = { ...finalMeta, ...(evt.data || {}) };
          onMeta?.(evt.data);
        } else if (evt.event === 'token') {
          if (evt.data?.text !== undefined) {
            onToken?.(evt.data.text);
          }
        } else if (evt.event === 'done') {
          completed = true;
          finalMeta = { ...finalMeta, ...(evt.data || {}) };
          onDone?.(evt.data);
        } else if (evt.event === 'error') {
          const msg = evt.data?.message || 'Unable to generate an AI response right now. Please try again.';
          onError?.(new Error(msg));
          return { aborted: false, completed: false, error: msg };
        }
      }
    }

    // Flush trailing decoder bytes
    const trailing = decoder.decode();
    if (trailing || buffer.trim()) {
      const parsed = parseSseChunk(buffer, `${trailing}\n\n`);
      for (const evt of parsed.events) {
        if (evt.event === 'token' && evt.data?.text !== undefined) {
          onToken?.(evt.data.text);
        } else if (evt.event === 'done') {
          completed = true;
          finalMeta = { ...finalMeta, ...(evt.data || {}) };
          onDone?.(evt.data);
        } else if (evt.event === 'error') {
          const msg = evt.data?.message || 'Streaming interrupted unexpectedly.';
          onError?.(new Error(msg));
          return { aborted: false, completed: false, error: msg };
        }
      }
    }

    if (!completed) {
      const msg = 'The AI response ended before completion.';
      onError?.(new Error(msg));
      return { aborted: false, completed: false, error: msg };
    }

    return { aborted: false, completed: true, ...finalMeta };
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      try {
        await reader.cancel();
      } catch {
        // ignore cancel error
      }
      return { aborted: true, completed: false };
    }
    throw err;
  }
}

export async function identifyBirdImage({
  attachment,
  question = '',
  conversationId = null,
  contextType = 'bird_identification',
  journalEntryId = null,
  retry = false,
  signal,
}) {
  const session = await getSession().catch(() => null);
  if (!session?.access_token) {
    throw new Error('Please sign in to identify bird photographs.');
  }

  let response;
  try {
    response = await fetch('/api/identify-bird', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      signal,
      body: JSON.stringify({
        attachment,
        question,
        conversationId,
        contextType,
        journalEntryId,
        retry: Boolean(retry),
      }),
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { aborted: true };
    }
    throw new Error('Network error while connecting to Birdie vision analysis. Please check your connection.');
  }

  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok) {
    throw new Error(json?.error || 'Unable to identify this bird photograph right now. Please try again.');
  }

  return {
    aborted: false,
    ...(json || {}),
  };
}

