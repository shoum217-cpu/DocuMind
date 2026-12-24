import { apiFetch } from './api';

export async function fetchCurrentUserProfile(signal) {
  const data = await apiFetch('/api/users/me', { signal });
  return data.user || null;
}

export async function fetchAvatarBlobUrl(variant = 'avatar', signal) {
  const path =
    variant === 'source'
      ? '/api/users/me/avatar?variant=source'
      : '/api/users/me/avatar';

  try {
    const response = await apiFetch(path, {
      rawResponse: true,
      signal,
    });
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  } catch (error) {
    if (error?.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function saveUserAvatar({
  avatarBlob,
  sourceBlob = null,
  cornerRadius,
  edits,
}) {
  const formData = new FormData();
  const avatarExt = avatarBlob.type === 'image/png' ? 'png' : 'webp';
  formData.append('avatar', avatarBlob, `avatar.${avatarExt}`);

  if (sourceBlob) {
    const srcExt = sourceBlob.type === 'image/png' ? 'png' : 'webp';
    formData.append('source', sourceBlob, `source.${srcExt}`);
  }

  formData.append('cornerRadius', String(cornerRadius ?? 25));
  if (edits) {
    formData.append('edits', JSON.stringify(edits));
  }

  return apiFetch('/api/users/me/avatar', {
    method: 'PUT',
    body: formData,
  });
}

export async function deleteUserAvatar() {
  return apiFetch('/api/users/me/avatar', {
    method: 'DELETE',
  });
}
