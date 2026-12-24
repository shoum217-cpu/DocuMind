import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import '../../styles/avatar.css';

export function getAvatarInitials(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'S';
  const words = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function Avatar({
  size = 32,
  name,
  src,
  cornerRadius,
  interactive = false,
  showChangeLabel = false,
  onClick,
  ariaLabel,
  className = '',
  title,
}) {
  const { user, avatarUrl, avatarMeta } = useAuth();
  const [imageFailed, setImageFailed] = useState(false);

  const resolvedSrc = src !== undefined ? src : avatarUrl;
  const resolvedRadius =
    typeof cornerRadius === 'number'
      ? cornerRadius
      : typeof avatarMeta?.cornerRadius === 'number'
        ? avatarMeta.cornerRadius
        : 25;
  const resolvedName = name || user?.username || 'Student';
  const initials = getAvatarInitials(resolvedName);

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc) && !imageFailed;
  const fontSizePx = Math.max(11, Math.round(size * 0.34));

  const sharedStyle = {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: `${resolvedRadius}%`,
    fontSize: `${fontSizePx}px`,
  };

  const content = (
    <>
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={`${resolvedName}'s profile avatar`}
          className="dm-avatar__img"
          onError={() => setImageFailed(true)}
          draggable={false}
        />
      ) : (
        <span className="dm-avatar__initials" aria-hidden="true">
          {initials}
        </span>
      )}

      {interactive && (
        <span className="dm-avatar__overlay" aria-hidden="true">
          <Camera size={size >= 72 ? 20 : 14} strokeWidth={2} />
          {showChangeLabel && size >= 72 && (
            <span className="dm-avatar__overlay-label">Change photo</span>
          )}
        </span>
      )}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        className={`dm-avatar dm-avatar--interactive ${
          showImage ? 'has-image' : ''
        } ${className}`.trim()}
        style={sharedStyle}
        onClick={onClick}
        aria-label={
          ariaLabel ||
          (showImage
            ? 'Change or edit profile picture'
            : 'Upload profile picture')
        }
        title={title}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`dm-avatar ${showImage ? 'has-image' : ''} ${className}`.trim()}
      style={sharedStyle}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
    >
      {content}
    </div>
  );
}
