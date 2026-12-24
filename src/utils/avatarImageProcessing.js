export const MAX_AVATAR_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_DECODED_DIMENSION = 4096;
export const TARGET_AVATAR_SIZE = 512;

export const SUPPORTED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const SUPPORTED_AVATAR_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

export const AVATAR_SHAPE_PRESETS = [
  { id: 'square', label: 'Square', radius: 0 },
  { id: 'rounded', label: 'Rounded square', radius: 25 },
  { id: 'circle', label: 'Circle', radius: 50 },
];

export const AVATAR_FILTERS = [
  { id: 'original', label: 'Original' },
  { id: 'bw', label: 'Black & White' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'vivid', label: 'Vivid' },
];

export const DEFAULT_ADJUSTMENTS = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  warmth: 0,
};

export const DEFAULT_AVATAR_EDIT_STATE = {
  zoom: 1,
  normPanX: 0,
  normPanY: 0,
  rotate90: 0,
  fineRotation: 0,
  flipH: false,
  flipV: false,
  cornerRadius: 25,
  filterId: 'original',
  filterIntensity: 100,
  adjustments: { ...DEFAULT_ADJUSTMENTS },
};

export function createInitialEditState(savedEdits, fallbackCornerRadius = 25) {
  if (!savedEdits || typeof savedEdits !== 'object') {
    return {
      ...DEFAULT_AVATAR_EDIT_STATE,
      cornerRadius: Number.isFinite(Number(fallbackCornerRadius))
        ? Math.min(50, Math.max(0, Math.round(Number(fallbackCornerRadius))))
        : 25,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
    };
  }

  return {
    zoom: Number.isFinite(Number(savedEdits.zoom))
      ? Math.min(4, Math.max(1, Number(savedEdits.zoom)))
      : 1,
    normPanX: Number.isFinite(Number(savedEdits.normPanX))
      ? Number(savedEdits.normPanX)
      : 0,
    normPanY: Number.isFinite(Number(savedEdits.normPanY))
      ? Number(savedEdits.normPanY)
      : 0,
    rotate90: [0, 90, 180, 270].includes(Number(savedEdits.rotate90))
      ? Number(savedEdits.rotate90)
      : 0,
    fineRotation: Number.isFinite(Number(savedEdits.fineRotation))
      ? Math.min(45, Math.max(-45, Number(savedEdits.fineRotation)))
      : 0,
    flipH: Boolean(savedEdits.flipH),
    flipV: Boolean(savedEdits.flipV),
    cornerRadius: Number.isFinite(Number(savedEdits.cornerRadius))
      ? Math.min(50, Math.max(0, Math.round(Number(savedEdits.cornerRadius))))
      : fallbackCornerRadius,
    filterId: AVATAR_FILTERS.some((f) => f.id === savedEdits.filterId)
      ? savedEdits.filterId
      : 'original',
    filterIntensity: Number.isFinite(Number(savedEdits.filterIntensity))
      ? Math.min(100, Math.max(0, Math.round(Number(savedEdits.filterIntensity))))
      : 100,
    adjustments: {
      brightness: Number(savedEdits.adjustments?.brightness) || 0,
      contrast: Number(savedEdits.adjustments?.contrast) || 0,
      saturation: Number(savedEdits.adjustments?.saturation) || 0,
      exposure: Number(savedEdits.adjustments?.exposure) || 0,
      warmth: Number(savedEdits.adjustments?.warmth) || 0,
    },
  };
}

function getFileExtension(filename) {
  const idx = String(filename || '').lastIndexOf('.');
  return idx >= 0 ? String(filename).slice(idx).toLowerCase() : '';
}

function detectImageSignature(bytes) {
  if (!bytes || bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WEBP: "RIFF" + 4 bytes + "WEBP"
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'image/webp';
  }

  return null;
}

export async function validateAvatarFile(file) {
  if (!file) {
    throw new Error('No file was selected.');
  }

  if (file.size === 0) {
    throw new Error('The selected image file is empty.');
  }

  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Image exceeds the 10 MB maximum file size.');
  }

  const ext = getFileExtension(file.name);
  if (ext === '.svg' || file.type === 'image/svg+xml') {
    throw new Error('SVG files are not supported. Use JPG, PNG, or WEBP.');
  }

  if (!SUPPORTED_AVATAR_EXTENSIONS.has(ext) && !SUPPORTED_AVATAR_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported format. Please select a JPG, PNG, or WEBP image.');
  }

  const headerSlice = await file.slice(0, 32).arrayBuffer();
  const detectedMime = detectImageSignature(new Uint8Array(headerSlice));
  if (!detectedMime) {
    throw new Error(
      'This file does not appear to be a valid JPG, PNG, or WEBP image.'
    );
  }

  return { detectedMime };
}

export function loadImageElementFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('The selected image has invalid dimensions.'));
        return;
      }
      if (
        img.naturalWidth > MAX_DECODED_DIMENSION ||
        img.naturalHeight > MAX_DECODED_DIMENSION
      ) {
        reject(
          new Error(
            `Image resolution (${img.naturalWidth}x${img.naturalHeight}) exceeds the ${MAX_DECODED_DIMENSION}px limit.`
          )
        );
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      reject(
        new Error('Unable to decode this image. The file may be corrupted.')
      );
    };
    img.src = url;
  });
}

export async function loadValidatedImageFromFile(file) {
  await validateAvatarFile(file);
  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElementFromUrl(tempUrl);
    return { img, objectUrl: tempUrl };
  } catch (err) {
    URL.revokeObjectURL(tempUrl);
    throw err;
  }
}

export function getCoverTransformMetrics(imgWidth, imgHeight, cropSize, editState) {
  const totalDeg = (editState.rotate90 || 0) + (editState.fineRotation || 0);
  const rad = (totalDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const absCos = Math.abs(cos);
  const absSin = Math.abs(sin);

  const reqExtent = cropSize * (absCos + absSin);
  const minCoverScale = Math.max(reqExtent / imgWidth, reqExtent / imgHeight);
  const zoom = Math.min(4, Math.max(1, Number(editState.zoom) || 1));
  const scale = minCoverScale * zoom;

  const halfImgW = (imgWidth * scale) / 2;
  const halfImgH = (imgHeight * scale) / 2;
  const reqHalf = reqExtent / 2;

  const maxDu = Math.max(0, halfImgW - reqHalf);
  const maxDv = Math.max(0, halfImgH - reqHalf);

  return {
    rad,
    cos,
    sin,
    scale,
    minCoverScale,
    maxDu,
    maxDv,
  };
}

export function clampNormalizedPan(
  normPanX,
  normPanY,
  imgWidth,
  imgHeight,
  editState
) {
  // Unit crop square (cropSize = 1) keeps pan completely resolution-independent
  const { cos, sin, maxDu, maxDv } = getCoverTransformMetrics(
    imgWidth,
    imgHeight,
    1,
    editState
  );

  const du = normPanX * cos + normPanY * sin;
  const dv = -normPanX * sin + normPanY * cos;

  const clampedDu = Math.min(maxDu, Math.max(-maxDu, du));
  const clampedDv = Math.min(maxDv, Math.max(-maxDv, dv));

  return {
    normPanX: clampedDu * cos - clampedDv * sin,
    normPanY: clampedDu * sin + clampedDv * cos,
  };
}

function computeFilterEffects(editState) {
  const intensity = Math.min(
    1,
    Math.max(0, (Number(editState.filterIntensity) ?? 100) / 100)
  );
  const filterId = editState.filterId || 'original';
  const adj = editState.adjustments || DEFAULT_ADJUSTMENTS;

  const exposureFactor = Math.pow(2, (Number(adj.exposure) || 0) / 65);
  let brightness = (1 + (Number(adj.brightness) || 0) * 0.01) * exposureFactor;
  let contrast = 1 + (Number(adj.contrast) || 0) * 0.012;
  let saturate = 1 + (Number(adj.saturation) || 0) * 0.016;
  let grayscale = 0;
  let sepia = 0;
  let tintColor = null;
  let tintAlpha = 0;

  if (filterId === 'bw') {
    grayscale = 1 * intensity;
    contrast *= 1 + 0.08 * intensity;
  } else if (filterId === 'warm') {
    saturate *= 1 + 0.12 * intensity;
    sepia += 0.18 * intensity;
    tintColor = 'rgba(255, 178, 92, 1)';
    tintAlpha = 0.12 * intensity;
  } else if (filterId === 'cool') {
    saturate *= 1 - 0.06 * intensity;
    contrast *= 1 + 0.05 * intensity;
    tintColor = 'rgba(98, 165, 255, 1)';
    tintAlpha = 0.14 * intensity;
  } else if (filterId === 'vintage') {
    sepia += 0.34 * intensity;
    contrast *= 1 - 0.04 * intensity;
    saturate *= 1 - 0.12 * intensity;
    brightness *= 1 + 0.03 * intensity;
    tintColor = 'rgba(232, 198, 148, 1)';
    tintAlpha = 0.1 * intensity;
  } else if (filterId === 'vivid') {
    saturate *= 1 + 0.34 * intensity;
    contrast *= 1 + 0.12 * intensity;
    brightness *= 1 + 0.03 * intensity;
  }

  const warmth = Number(adj.warmth) || 0;
  let warmthTintColor = null;
  let warmthTintAlpha = 0;
  if (warmth > 0) {
    warmthTintColor = 'rgba(255, 176, 88, 1)';
    warmthTintAlpha = (warmth / 50) * 0.18;
  } else if (warmth < 0) {
    warmthTintColor = 'rgba(94, 164, 255, 1)';
    warmthTintAlpha = (Math.abs(warmth) / 50) * 0.18;
  }

  const cssFilterParts = [
    `brightness(${Math.max(0.2, brightness).toFixed(3)})`,
    `contrast(${Math.max(0.2, contrast).toFixed(3)})`,
    `saturate(${Math.max(0, saturate).toFixed(3)})`,
  ];
  if (grayscale > 0.001) {
    cssFilterParts.push(`grayscale(${Math.min(1, grayscale).toFixed(3)})`);
  }
  if (sepia > 0.001) {
    cssFilterParts.push(`sepia(${Math.min(1, sepia).toFixed(3)})`);
  }

  return {
    filterString: cssFilterParts.join(' '),
    tintColor,
    tintAlpha,
    warmthTintColor,
    warmthTintAlpha,
  };
}

export function drawEditedImagePass(
  ctx,
  img,
  centerX,
  centerY,
  cropSize,
  editState
) {
  const { rad, scale } = getCoverTransformMetrics(
    img.naturalWidth,
    img.naturalHeight,
    cropSize,
    editState
  );
  const clamped = clampNormalizedPan(
    editState.normPanX || 0,
    editState.normPanY || 0,
    img.naturalWidth,
    img.naturalHeight,
    editState
  );

  const tx = clamped.normPanX * cropSize;
  const ty = clamped.normPanY * cropSize;
  const effects = computeFilterEffects(editState);

  ctx.save();
  ctx.translate(centerX + tx, centerY + ty);
  ctx.rotate(rad);
  ctx.scale(editState.flipH ? -1 : 1, editState.flipV ? -1 : 1);
  ctx.scale(scale, scale);

  if ('filter' in ctx) {
    ctx.filter = effects.filterString;
  }

  ctx.drawImage(
    img,
    -img.naturalWidth / 2,
    -img.naturalHeight / 2,
    img.naturalWidth,
    img.naturalHeight
  );

  if ('filter' in ctx) {
    ctx.filter = 'none';
  }

  if (effects.tintColor && effects.tintAlpha > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = effects.tintAlpha;
    ctx.fillStyle = effects.tintColor;
    ctx.fillRect(
      -img.naturalWidth / 2,
      -img.naturalHeight / 2,
      img.naturalWidth,
      img.naturalHeight
    );
    ctx.restore();
  }

  if (effects.warmthTintColor && effects.warmthTintAlpha > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = effects.warmthTintAlpha;
    ctx.fillStyle = effects.warmthTintColor;
    ctx.fillRect(
      -img.naturalWidth / 2,
      -img.naturalHeight / 2,
      img.naturalWidth,
      img.naturalHeight
    );
    ctx.restore();
  }

  ctx.restore();
}

export function traceRoundedSquarePath(ctx, x, y, size, radiusPercent) {
  const radiusPx = Math.min(size / 2, Math.max(0, (radiusPercent / 100) * size));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, size, size, radiusPx);
  } else {
    ctx.moveTo(x + radiusPx, y);
    ctx.lineTo(x + size - radiusPx, y);
    ctx.quadraticCurveTo(x + size, y, x + size, y + radiusPx);
    ctx.lineTo(x + size, y + size - radiusPx);
    ctx.quadraticCurveTo(x + size, y + size, x + size - radiusPx, y + size);
    ctx.lineTo(x + radiusPx, y + size);
    ctx.quadraticCurveTo(x, y + size, x, y + size - radiusPx);
    ctx.lineTo(x, y + radiusPx);
    ctx.quadraticCurveTo(x, y, x + radiusPx, y);
    ctx.closePath();
  }
}

export function renderSquareAvatarPreview(canvas, img, editState, outputSize) {
  if (!canvas || !img) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pixelSize = Math.round(outputSize * dpr);

  if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
    canvas.width = pixelSize;
    canvas.height = pixelSize;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, pixelSize, pixelSize);
  ctx.save();
  traceRoundedSquarePath(
    ctx,
    0,
    0,
    pixelSize,
    editState.cornerRadius ?? 25
  );
  ctx.clip();
  drawEditedImagePass(
    ctx,
    img,
    pixelSize / 2,
    pixelSize / 2,
    pixelSize,
    editState
  );
  ctx.restore();
}

export function renderCropStageCanvas(
  canvas,
  img,
  editState,
  { showGrid = false } = {}
) {
  if (!canvas || !img) return null;

  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const minSide = Math.min(width, height);
  const cropSize = Math.round(minSide * 0.78);
  const cropX = Math.round((width - cropSize) / 2);
  const cropY = Math.round((height - cropSize) / 2);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0e0e12';
  ctx.fillRect(0, 0, width, height);

  // Full transformed image centered on crop center
  drawEditedImagePass(
    ctx,
    img,
    width / 2,
    height / 2,
    cropSize,
    editState
  );

  // Darkened scrim outside the 1:1 crop square
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(cropX, cropY, cropSize, cropSize);
  ctx.fillStyle = 'rgba(11, 11, 13, 0.72)';
  ctx.fill('evenodd');
  ctx.restore();

  // Slightly softer corner overlay showing live avatar corner radius shape inside the 1:1 crop square
  const radiusPct = Number(editState.cornerRadius ?? 25);
  if (radiusPct > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cropX, cropY, cropSize, cropSize);
    const radiusPx = Math.min(cropSize / 2, (radiusPct / 100) * cropSize);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(cropX, cropY, cropSize, cropSize, radiusPx);
    }
    ctx.fillStyle = 'rgba(11, 11, 13, 0.34)';
    ctx.fill('evenodd');
    ctx.restore();
  }

  // Rule-of-thirds grid while dragging
  if (showGrid) {
    ctx.save();
    traceRoundedSquarePath(ctx, cropX, cropY, cropSize, radiusPct);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = Math.max(1, dpr);
    for (let i = 1; i <= 2; i += 1) {
      const gx = cropX + (cropSize * i) / 3;
      const gy = cropY + (cropSize * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, cropY);
      ctx.lineTo(gx, cropY + cropSize);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cropX, gy);
      ctx.lineTo(cropX + cropSize, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Thin 1:1 square guide + bright lavender/white shape outline
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.strokeRect(cropX + 0.5, cropY + 0.5, cropSize - 1, cropSize - 1);

  traceRoundedSquarePath(ctx, cropX, cropY, cropSize, radiusPct);
  ctx.strokeStyle = 'rgba(244, 244, 246, 0.92)';
  ctx.lineWidth = Math.max(1.5, 1.5 * dpr);
  ctx.stroke();
  ctx.restore();

  return { cropSizeCss: cropSize / dpr };
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function encodeCanvasBestFormat(canvas, quality = 0.9) {
  const webpBlob = await canvasToBlob(canvas, 'image/webp', quality);
  if (webpBlob && webpBlob.type === 'image/webp') {
    return webpBlob;
  }
  const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
  if (!pngBlob) {
    throw new Error('Failed to encode processed image.');
  }
  return pngBlob;
}

export async function exportEditedAvatarBlobs(
  img,
  editState,
  { includeSourceBlob = false } = {}
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    throw new Error('No valid image loaded for export.');
  }

  // Compute cropped pixel coverage to avoid unnecessarily upscaling small photos
  const minNatDim = Math.min(img.naturalWidth, img.naturalHeight);
  const effectivePixels = Math.round(
    minNatDim / Math.max(1, Number(editState.zoom) || 1)
  );
  const outputSize = Math.max(
    128,
    Math.min(TARGET_AVATAR_SIZE, effectivePixels || TARGET_AVATAR_SIZE)
  );

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = outputSize;
  outputCanvas.height = outputSize;
  const outCtx = outputCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Unable to initialize image export canvas.');
  }

  // Preserve full square image content cleanly (corner radius is applied via CSS)
  drawEditedImagePass(
    outCtx,
    img,
    outputSize / 2,
    outputSize / 2,
    outputSize,
    editState
  );

  const avatarBlob = await encodeCanvasBestFormat(outputCanvas, 0.9);

  let sourceBlob = null;
  if (includeSourceBlob) {
    // Strip metadata & cap sanitized local source size for non-destructive re-editing
    const maxSourceEdge = 1600;
    const scaleFactor = Math.min(
      1,
      maxSourceEdge / Math.max(img.naturalWidth, img.naturalHeight)
    );
    const srcW = Math.max(1, Math.round(img.naturalWidth * scaleFactor));
    const srcH = Math.max(1, Math.round(img.naturalHeight * scaleFactor));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = srcW;
    srcCanvas.height = srcH;
    const srcCtx = srcCanvas.getContext('2d');
    if (srcCtx) {
      srcCtx.drawImage(img, 0, 0, srcW, srcH);
      sourceBlob = await encodeCanvasBestFormat(srcCanvas, 0.92);
    }
  }

  return {
    avatarBlob,
    sourceBlob,
    outputSize,
  };
}
