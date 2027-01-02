// Silent MP4 export of the current scene (v0.9.0 Stage 2). Frames come from window.hyperframe.
const $ = (id) => document.getElementById(id);
const MAX_SECONDS = 60;
const SIZES = { '720p': [1280, 720, 5e6], '480p': [854, 480, 2.5e6] };
const Cancelled = class extends Error {};
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const css = el('style', { textContent: '#mp4{position:fixed;inset:0;z-index:100;overflow:auto;background:#10141c;color:#e8edf5;padding:calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 16px);touch-action:manipulation}#mp4>*{display:block;box-sizing:border-box;width:100%;max-width:640px;margin:10px auto}#mp4 button,#mp4 a{min-height:48px;font:600 16px/48px system-ui;border:0;border-radius:8px;background:#ffd23f;color:#111;text-align:center;text-decoration:none;padding:0}#mp4 canvas,#mp4 video{border-radius:8px;background:#000}#mp4 [hidden]{display:none}#mp4 pre{white-space:pre-wrap;font-size:12px}' });

// The dialogue caption is HTML over the 3D view, so it is drawn onto each video frame here.
function drawCaption(g, w, h) {
  const cap = $('cap');
  if (!cap || cap.hidden || !cap.textContent) return;
  const size = Math.round(h / 22);
  g.font = `${size}px system-ui`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = [''];
  for (const word of cap.textContent.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && g.measureText(next).width > w * 0.8) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  const row = size * 1.35, height = lines.length * row + size * 0.6, top = h - height - h * 0.05;
  g.fillStyle = 'rgba(0,0,0,0.7)';
  g.fillRect(w * 0.08, top, w * 0.84, height);
  g.fillStyle = '#fff';
  lines.forEach((line, n) => g.fillText(line, w / 2, top + size * 0.3 + row * (n + 0.5), w * 0.82));
}

let running = false;

async function exportScene(ui, { width, height, bitrate, fps, frames }) {
  const mb = await ui.wait(import('mediabunny'), 20000, 'Loading the MP4 library');
  const canvas = ui.canvas, g = canvas.getContext('2d'), view = $('view');
  canvas.width = width;
  canvas.height = height;
  const level = fps > 30 ? '28' : '1f';
  const settings = [
    { fullCodecString: `avc1.4d00${level}`, latencyMode: 'quality' },
    { fullCodecString: `avc1.4d00${level}`, latencyMode: 'realtime' },
    { fullCodecString: `avc1.42c0${level}`, latencyMode: 'realtime' },
  ];
  let failure;
  // Each setting is a complete attempt from frame 0; the renderer gives the same frames every time.
  for (const setting of settings) {
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
    let session, packets = 0, encoding = true;
    try {
      const video = new mb.CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2, ...setting, onEncodedPacket: () => { packets++; } });
      output.addVideoTrack(video, { frameRate: fps });
      await ui.wait(output.start(), 10000, 'Starting the file');
      encoding = false;
      session = window.hyperframe.begin({ fps, width, height });
      for (let n = 0; n < frames; n++) {
        ui.check();
        session.renderFrame(n);
        g.drawImage(view, 0, 0, width, height);
        drawCaption(g, width, height);
        ui.progress(n, frames, `Frame ${n + 1} of ${frames}`);
        encoding = true;
        await ui.wait(video.add(n / fps, 1 / fps), 15000, 'The video encoder');
        encoding = false;
        await new Promise((r) => setTimeout(r)); // let the progress bar and Cancel respond
      }
      video.close();
      ui.progress(frames, frames, 'Writing the MP4…');
      encoding = true;
      await ui.wait(output.finalize(), 30000, 'Finishing the file');
      if (packets !== frames) throw new Error(`The video encoder returned ${packets} of ${frames} frames`);
      return { mb, buffer: output.target.buffer };
    } catch (error) {
      output.cancel().catch(() => {});
      // Only encoder trouble is worth another setting.
      if (error instanceof Cancelled || !encoding) throw error;
      ui.log(`${setting.fullCodecString} ${setting.latencyMode}: ${error.message}`);
      failure = error;
    } finally {
      session?.end(); // puts the preview back
    }
  }
  throw new Error(`This browser could not encode the video. ${failure.message}`);
}

// Reads the finished file back before offering it.
async function verify({ mb, buffer }, { width, height, fps, frames }) {
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(new Blob([buffer])) });
  const video = await input.getPrimaryVideoTrack();
  const size = video && `${await video.getDisplayWidth()}×${await video.getDisplayHeight()}`;
  const count = video && (await video.computePacketStats()).packetCount;
  const length = video && (await video.computeDuration());
  if (size !== `${width}×${height}` || count !== frames || Math.abs(length - frames / fps) > 0.05) throw new Error(`The file failed its check (${size}, ${count} frames, ${length}s)`);
  return `H.264, ${size}, ${count} frames, ${length.toFixed(2)}s, ${(buffer.byteLength / 1e6).toFixed(1)} MB, no audio`;
}

function openPanel() {
  const field = (label) => Number(document.querySelector(`#tl input[aria-label="${label}"]`)?.value);
  const fps = field('Frames per second') || 30, duration = field('Duration (seconds)') || 10;
  const seconds = Math.min(duration, MAX_SECONDS), frames = Math.round(seconds * fps);
  const title = el('h2', { textContent: 'Export silent MP4' });
  const info = el('p', { textContent: `${seconds}s at ${fps} FPS (${frames} frames). No sound yet.${duration > MAX_SECONDS ? ` Only the first ${MAX_SECONDS}s of ${duration}s will be exported.` : ''} Keep this screen open while it runs.` });
  const size = el('select', { ariaLabel: 'Resolution' }, new Option('720p landscape (1280×720)', '720p'), new Option('480p, faster and smaller (854×480)', '480p'));
  const start = el('button', { textContent: 'Start export' }), close = el('button', { textContent: 'Close' }), cancel = el('button', { textContent: 'Cancel export', hidden: true });
  const canvas = el('canvas', { hidden: true }), bar = el('progress', { max: 1, value: 0, hidden: true, ariaLabel: 'Export progress' });
  const status = el('p', { role: 'status' }), details = el('pre');
  const player = el('video', { controls: true, playsInline: true, hidden: true });
  const share = el('button', { textContent: 'Save or share MP4', hidden: true }), download = el('a', { textContent: 'Download MP4', hidden: true });
  const panel = el('div', { id: 'mp4', role: 'dialog', ariaLabel: 'Export MP4' }, title, info, size, start, canvas, bar, status, cancel, player, share, download, details, close);
  // Nothing behind the panel can be touched or focused while it is open.
  const behind = [...document.body.children].filter((c) => !c.inert);
  for (const c of behind) c.inert = true;
  document.body.append(panel);
  let url = '', stop = () => {};

  close.onclick = () => {
    player.removeAttribute('src');
    URL.revokeObjectURL(url);
    panel.remove();
    for (const c of behind) c.inert = false;
  };

  start.onclick = async () => {
    const [width, height, bitrate] = SIZES[size.value];
    const job = { width, height, bitrate, fps, frames };
    let reason = null, reject;
    const stopped = new Promise((_, r) => { reject = r; });
    stopped.catch(() => {});
    stop = (message) => { if (!reason) { reason = new Cancelled(message); reject(reason); } };
    const hidden = () => { if (document.hidden) stop('The export stopped because you left the page or locked the phone.'); };
    const lost = () => stop('The 3D view ran out of graphics memory. Close other tabs and try 480p.');
    const ui = {
      canvas,
      check: () => { if (reason) throw reason; },
      log: (text) => { details.textContent += text + '\n'; },
      progress: (n, total, text) => { bar.value = n / total; status.textContent = text; },
      wait: (promise, ms, what) => {
        let timer;
        const slow = new Promise((_, r) => { timer = setTimeout(() => r(new Error(`${what} gave no response for ${ms / 1000}s`)), ms); });
        return Promise.race([promise, slow, stopped]).finally(() => clearTimeout(timer));
      },
    };
    running = true;
    start.disabled = size.disabled = true;
    for (const e of [close, player, share, download]) e.hidden = true;
    for (const e of [canvas, bar, cancel]) e.hidden = false;
    details.textContent = '';
    player.removeAttribute('src');
    URL.revokeObjectURL(url);
    document.addEventListener('visibilitychange', hidden);
    $('view').addEventListener('webglcontextlost', lost);
    let lock;
    try {
      if (!window.VideoEncoder || !window.VideoFrame) throw new Error('This browser cannot encode video. On iPhone, update to iOS 26 or later.');
      navigator.wakeLock?.request('screen').then((l) => { lock = l; if (!running) l.release(); }, () => {});
      status.textContent = 'Preparing…';
      // Give a just-moved camera time to be saved before the renderer takes it over.
      await ui.wait(new Promise((r) => setTimeout(r, 900)), 5000, 'Preparing');
      const result = await exportScene(ui, job);
      status.textContent = 'Checking the file…';
      const summary = await ui.wait(verify(result, job), 30000, 'The file check');
      ui.check();
      const file = new File([result.buffer], `hyperframe-${width}x${height}.mp4`, { type: 'video/mp4' });
      url = URL.createObjectURL(file);
      player.src = download.href = url;
      download.download = file.name;
      player.hidden = download.hidden = false;
      share.hidden = !navigator.canShare?.({ files: [file] });
      // Called straight from the tap, as Safari requires.
      share.onclick = () => navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') ui.log(e.message); });
      canvas.hidden = true;
      status.textContent = 'MP4 ready. ' + summary;
    } catch (error) {
      status.textContent = (error instanceof Cancelled ? '' : 'Export failed: ') + error.message;
      canvas.hidden = true;
    } finally {
      running = false;
      lock?.release().catch(() => {});
      document.removeEventListener('visibilitychange', hidden);
      $('view').removeEventListener('webglcontextlost', lost);
      bar.hidden = cancel.hidden = true;
      close.hidden = false;
      start.disabled = size.disabled = false;
    }
  };
  cancel.onclick = () => stop('Export cancelled.');
}

const button = el('button', { id: 'export-mp4', textContent: 'Export MP4' });
button.onclick = () => {
  if (!window.appReady || !window.hyperframe) return void ($('saved').textContent = 'The scene is still loading.');
  if ($('tl')?.querySelector('button')?.textContent.includes('Pause')) return void ($('saved').textContent = 'Pause the preview, then export.');
  openPanel();
};
document.head.append(css);
$('editor').insertBefore(el('div', { className: 'row' }, button), $('hint'));
