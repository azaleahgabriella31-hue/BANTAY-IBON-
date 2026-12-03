import supabase, { formatSupabaseError } from '../supabase.js';
import { validateUploadFile } from '../utils/pure-logic.js';

export async function updateUserProfile(userId, { fullName, avatarPath }) {
  const payload = {
    full_name: String(fullName || '').trim(),
  };
  if (avatarPath !== undefined) {
    payload.avatar_url = avatarPath;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to update your profile.'));
  }
  return data;
}

export async function uploadUserAvatar(userId, file) {
  const validation = validateUploadFile(file, { allowDocuments: false, maxBytes: 2 * 1024 * 1024 });
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const objectPath = `${userId}/avatar-${crypto.randomUUID()}.${validation.extension}`;
  const { error: uploadError } = await supabase.storage
    .from('bird-journal-uploads')
    .upload(objectPath, file, {
      contentType: validation.mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(formatSupabaseError(uploadError, 'Unable to upload avatar image.'));
  }

  const { data: signedData } = await supabase.storage
    .from('bird-journal-uploads')
    .createSignedUrl(objectPath, 3600);

  return { objectPath, signedUrl: signedData?.signedUrl || '' };
}

export async function resolveAvatarUrl(avatarValue) {
  if (!avatarValue) return '';
  if (/^https?:\/\//i.test(avatarValue)) return avatarValue;
  const { data } = await supabase.storage
    .from('bird-journal-uploads')
    .createSignedUrl(avatarValue, 3600);
  return data?.signedUrl || '';
}
