// Parse user-selected files directly. No media URL, remote decoder or upload.
const width = 540, height = 960;
const ext = file => (file.name || '').split('.').pop().toLowerCase();

async function openVideo(file) {
  if (!(file instanceof Blob) || !file.size || !['mp4', 'mov', 'm4v'].includes(ext(file))) {
    throw new TypeError('Choose an MP4, MOV or M4V file.');
  }
  const { Input, BlobSource, MP4, QTFF, CanvasSink } = await import('./vendor/mediabunny-1.66.8.min.js');
  const input = new Input({ formats: [MP4, QTFF], source: new BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('No video track found.');
    return { input, track, CanvasSink };
  } catch (error) {
    input.dispose();
    throw error;
  }
}

export async function metadata(file) {
  const { input, track } = await openVideo(file);
  try {
    const [videoWidth, videoHeight, duration] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(), input.computeDuration()
    ]);
    if (![videoWidth, videoHeight, duration].every(n => Number.isFinite(n) && n > 0)) {
      throw new Error('Incomplete video metadata.');
    }
    return { videoWidth, videoHeight, duration };
  } finally {
    input.dispose();
  }
}

async function drawImage(file, ctx) {
  // createImageBitmap also understands other formats. Check the file bytes so
  // renaming an unsupported image to .jpg cannot silently bypass this list.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const magic = String.fromCharCode(...header);
  if (!magic.startsWith('\xff\xd8\xff') && !magic.startsWith('\x89PNG\r\n\x1a\n') &&
      !(magic.startsWith('RIFF') && magic.slice(8) === 'WEBP')) {
    throw new TypeError('Choose a JPEG, PNG or WebP image.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const w = bitmap.width * scale, h = bitmap.height * scale;
    ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
  } finally {
    bitmap.close();
  }
}

export async function preview(file, canvas) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext(file))) {
    await drawImage(file, ctx);
    return { play() {}, pause() {}, dispose() {} };
  }

  const { input, track, CanvasSink } = await openVideo(file);
  try {
    if (!(await track.canDecode())) throw new Error('Unsupported video codec.');
    const sink = new CanvasSink(track, { width, height, fit: 'cover', poolSize: 2 });
    const start = await track.getFirstTimestampOrNull();
    const first = start === null ? null : await sink.getCanvas(start);
    if (!first) throw new Error('No readable video frame.');
    ctx.drawImage(first.canvas, 0, 0);

    // Only one frame can be waiting for presentation. Stop the iterator on
    // pause so a hidden/stopped preview never keeps decoding in the background.
    let position = start, stream = null, timer, disposed = false;
    const emit = name => canvas.dispatchEvent(new Event(name));
    function pause() {
      if (!stream) return;
      clearTimeout(timer);
      const previous = stream;
      stream = null;
      previous.return().catch(() => {}); // Disposal can interrupt an in-flight read.
      emit('pause');
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      pause();
      input.dispose();
    }
    function play() {
      if (disposed || stream) return;
      const current = stream = sink.canvases(position);
      const origin = performance.now() - position * 1000;
      async function advance() {
        try {
          const { value, done } = await current.next();
          if (stream !== current) return;
          if (done) {
            position = start;
            pause();
            return;
          }
          const delay = origin + value.timestamp * 1000 - performance.now();
          timer = setTimeout(() => {
            if (stream !== current) return;
            try {
              ctx.drawImage(value.canvas, 0, 0);
            } catch {
              dispose();
              emit('error');
              return;
            }
            position = value.timestamp;
            advance();
          }, Math.max(0, delay));
        } catch {
          if (stream !== current) return;
          dispose();
          emit('error');
        }
      }
      emit('play');
      if (stream === current) advance();
    }
    return { play, pause, dispose };
  } catch (error) {
    input.dispose();
    throw error;
  }
}
