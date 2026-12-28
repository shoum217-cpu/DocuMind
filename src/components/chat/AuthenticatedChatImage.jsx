import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { apiFetch } from '../../services/api';

export default function AuthenticatedChatImage({
  attachment,
  onPreview,
}) {
  const [blobUrl, setBlobUrl] = useState(attachment?.previewUrl || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (attachment?.previewUrl) {
      setBlobUrl(attachment.previewUrl);
      setFailed(false);
      return undefined;
    }

    if (!attachment?.imageId) {
      setBlobUrl(null);
      setFailed(true);
      return undefined;
    }

    const controller = new AbortController();
    let objectUrl = null;
    let cancelled = false;

    const loadImage = async () => {
      try {
        const response = await apiFetch(`/api/images/${attachment.imageId}/file`, {
          rawResponse: true,
          signal: controller.signal,
        });
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setFailed(false);
      } catch (error) {
        if (error?.name === 'AbortError' || cancelled) return;
        setFailed(true);
      }
    };

    loadImage();

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [attachment?.imageId, attachment?.previewUrl]);

  if (failed || !blobUrl) {
    return (
      <span className="chat-attachment-pill">
        <ImageIcon size={13} />
        <span>{attachment?.name || 'Image unavailable'}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      className="chat-image-thumb-btn"
      onClick={() => onPreview?.({ src: blobUrl, name: attachment?.name || 'Image' })}
      aria-label={`Open preview of ${attachment?.name || 'attached image'}`}
      title="Click to enlarge"
    >
      <img
        src={blobUrl}
        alt={attachment?.name || 'Attached image'}
        className="chat-image-thumb"
        onError={() => setFailed(true)}
      />
    </button>
  );
}
