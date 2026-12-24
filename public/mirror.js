// 실시간 미러링 디코더: 서버의 raw H.264(Annex B) 스트림을 WebCodecs 로 디코딩해 canvas 에 그립니다.
'use strict';
window.LiveMirror = class LiveMirror {
  constructor(canvas, { onInfo, onStop } = {}) {
    this.canvas = canvas;
    // desynchronized: 화면 합성을 기다리지 않고 바로 그림 (지연 감소)
    this.ctx = canvas.getContext('2d', { desynchronized: true, alpha: false });
    this.onInfo = onInfo || (() => {});
    this.onStop = onStop || (() => {});
    this.running = false;
    this.devW = 0; this.devH = 0;
    this.frames = 0; this.fps = 0;
  }

  static supported() { return typeof VideoDecoder !== 'undefined'; }

  async start(url) {
    this.stop();
    this.running = true;
    this.abort = new AbortController();
    this.sps = null; this.pps = null; this.configuredSps = ''; this.waitKey = true; this.ts = 0;
    this.newDecoder();
    this.fpsTimer = setInterval(() => { this.fps = this.frames; this.frames = 0; this.onInfo({ fps: this.fps, w: this.canvas.width, h: this.canvas.height }); }, 1000);
    try {
      const r = await fetch(url, { signal: this.abort.signal });
      if (!r.ok) throw new Error('미러링 연결 실패 (' + r.status + ')');
      const ds = (r.headers.get('X-Dev-Size') || '').split('x').map(Number);
      this.devW = ds[0] || 0; this.devH = ds[1] || 0;
      const reader = r.body.getReader();
      let buf = new Uint8Array(0);
      while (this.running) {
        const { value, done } = await reader.read();
        if (done) break;
        clearTimeout(this.flushTimer);
        buf = concat(buf, value);
        buf = this.parse(buf);
        // 다음 데이터가 잠깐 안 오면 남은 조각도 완성된 프레임으로 보고 바로 디코딩 (마지막 프레임 지연 방지)
        if (buf.length > 4) {
          this.flushTimer = setTimeout(() => {
            const sc = buf[2] === 1 ? 3 : 4;
            this.nal(buf.subarray(sc));
            buf = new Uint8Array(0);
          }, 3);
        }
      }
    } catch (e) {
      if (this.running && e.name !== 'AbortError') this.onInfo({ error: e.message });
    }
    if (this.running) { this.running = false; this.cleanup(); this.onStop(); }
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    try { this.abort && this.abort.abort(); } catch (_) {}
    this.cleanup();
  }

  cleanup() {
    clearInterval(this.fpsTimer);
    try { this.decoder && this.decoder.state !== 'closed' && this.decoder.close(); } catch (_) {}
    this.decoder = null;
  }

  newDecoder() {
    try { this.decoder && this.decoder.state !== 'closed' && this.decoder.close(); } catch (_) {}
    this.decoder = new VideoDecoder({
      output: frame => {
        if (this.canvas.width !== frame.displayWidth || this.canvas.height !== frame.displayHeight) {
          this.canvas.width = frame.displayWidth; this.canvas.height = frame.displayHeight;
        }
        this.ctx.drawImage(frame, 0, 0);
        frame.close();
        this.frames++;
      },
      error: e => { console.warn('decoder', e); this.configuredSps = ''; this.waitKey = true; setTimeout(() => this.running && this.newDecoder(), 0); },
    });
    this.configuredSps = '';
  }

  // 버퍼에서 완성된 NAL 단위를 꺼내 처리하고 남은 부분을 돌려줌
  parse(buf) {
    const starts = [];
    for (let i = 0; i + 3 <= buf.length; i++) {
      if (buf[i] === 0 && buf[i + 1] === 0 && (buf[i + 2] === 1 || (buf[i + 2] === 0 && buf[i + 3] === 1))) {
        const len = buf[i + 2] === 1 ? 3 : 4;
        starts.push([i, len]);
        i += len - 1;
      }
    }
    if (starts.length < 2) return buf;
    for (let k = 0; k < starts.length - 1; k++) {
      const [s, len] = starts[k];
      this.nal(buf.subarray(s + len, starts[k + 1][0]));
    }
    return buf.slice(starts[starts.length - 1][0]);
  }

  nal(n) {
    if (!n.length) return;
    const type = n[0] & 0x1f;
    if (type === 7) { this.sps = n.slice(); return; }
    if (type === 8) { this.pps = n.slice(); return; }
    if (type !== 1 && type !== 5) return;
    const key = type === 5;
    if (key && this.sps) {
      const id = hex(this.sps);
      if (id !== this.configuredSps) {
        if (this.decoder.state === 'closed') this.newDecoder();
        const codec = 'avc1.' + hex(this.sps.subarray(1, 4));
        this.decoder.configure({ codec, optimizeForLatency: true });
        this.configuredSps = id;
      }
      this.waitKey = false;
    }
    if (this.waitKey || !this.configuredSps || this.decoder.state !== 'configured') return;
    const SC = [0, 0, 0, 1];
    const parts = key ? [SC, this.sps, SC, this.pps || [], SC, n] : [SC, n];
    const data = concat(...parts.map(p => (p instanceof Uint8Array ? p : new Uint8Array(p))));
    this.ts += 16666;
    try { this.decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: this.ts, data })); } catch (e) { this.waitKey = true; }
  }
};

function concat(...arrs) {
  let n = 0; for (const a of arrs) n += a.length;
  const out = new Uint8Array(n); let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
function hex(a) { return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
