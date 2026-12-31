export class VideoExporter {
  constructor(canvas) {
    this.canvas = canvas;
    this.recorder = null;
    this.chunks = [];
    this.isRecording = false;
    this.startTime = 0;
    this.mimeType = this._pickMimeType();
  }

  _pickMimeType() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return '';
  }

  get isSupported() {
    return typeof MediaRecorder !== 'undefined' && typeof this.canvas.captureStream === 'function';
  }

  start(fps = 60) {
    if (!this.isSupported || this.isRecording) return false;
    const stream = this.canvas.captureStream(fps);
    const options = this.mimeType ? { mimeType: this.mimeType, videoBitsPerSecond: 12_000_000 } : { videoBitsPerSecond: 12_000_000 };

    this.chunks = [];
    this.recorder = new MediaRecorder(stream, options);
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };

    this.recorder.start(250);
    this.isRecording = true;
    this.startTime = performance.now();
    return true;
  }

  stop(filenamePrefix = 'astra-engine') {
    return new Promise((resolve) => {
      if (!this.isRecording || !this.recorder) {
        resolve(null);
        return;
      }

      this.recorder.onstop = () => {
        const type = this.recorder.mimeType || this.mimeType || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this.chunks, { type });
        const url = URL.createObjectURL(blob);
        const filename = `${filenamePrefix}-${Date.now()}.${ext}`;

        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();

        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        this.isRecording = false;
        resolve({ blob, filename, type });
      };

      this.recorder.stop();
    });
  }

  get elapsedSeconds() {
    if (!this.isRecording) return 0;
    return (performance.now() - this.startTime) / 1000;
  }
}
