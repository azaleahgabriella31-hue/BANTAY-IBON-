import supabase, { formatSupabaseError } from '../supabase.js';
import { validateUploadFile } from '../utils/pure-logic.js';
import { optimizeBirdImageFile } from '../utils/image-optimizer.js';
import { getSession } from '../auth/auth-service.js';

export async function fetchUserConversations(userId) {
  if (!userId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('ai_conversations')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load AI conversation history.') };
  }
  return { data: data || [], error: null };
}

export async function fetchConversationMessages(conversationId, userId) {
  if (!conversationId || !userId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('ai_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load conversation messages.') };
  }
  return { data: data || [], error: null };
}

export async function createConversation(userId, { title, contextType = 'general', speciesId = null, journalEntryId = null }) {
  const { data, error } = await supabase
    .from('ai_conversations')
    .insert({
      user_id: userId,
      title: String(title || 'New Bird Conversation').slice(0, 120),
      context_type: contextType,
      species_id: speciesId || null,
      journal_entry_id: journalEntryId || null,
    })
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to create conversation.'));
  }
  return data;
}

export async function renameConversation(userId, conversationId, title) {
  const { data, error } = await supabase
    .from('ai_conversations')
    .update({ title: String(title || '').trim().slice(0, 120) || 'Bird Conversation' })
    .eq('id', conversationId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to rename conversation.'));
  }
  return data;
}

export async function autoGenerateConversationTitle(conversationId) {
  if (!conversationId) return null;
  const session = await getSession().catch(() => null);
  if (!session?.access_token) return null;

  try {
    const res = await fetch('/api/ai/auto-title', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ conversationId }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.title || null;
  } catch {
    return null;
  }
}

export async function deleteConversation(userId, conversationId) {
  const { error } = await supabase
    .from('ai_conversations')
    .delete()
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to delete conversation.'));
  }
}

export async function uploadAiAttachment(userId, file) {
  const initialCheck = validateUploadFile(file, { allowDocuments: true });
  if (!initialCheck.valid) {
    throw new Error(initialCheck.error);
  }

  const processedFile =
    initialCheck.kind === 'image' ? await optimizeBirdImageFile(file) : file;

  const validation = validateUploadFile(processedFile, { allowDocuments: true });
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const objectPath = `${userId}/ai-${crypto.randomUUID()}.${validation.extension}`;
  const { error } = await supabase.storage
    .from('bird-journal-uploads')
    .upload(objectPath, processedFile, {
      contentType: validation.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Your attachment could not be uploaded. Please try again.'));
  }

  return {
    path: objectPath,
    type: validation.mimeType,
    kind: validation.kind,
    name: file.name || processedFile.name,
  };
}
