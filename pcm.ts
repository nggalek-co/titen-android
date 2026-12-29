export function wav(pcm) {
  const bytes = new Uint8Array(pcm.byteLength + 44);
  const view = new DataView(bytes.buffer);
  function label(i, text) {
    for (const c of text) bytes[i++] = c.charCodeAt(0);
  }
  label(0, "RIFF");
  label(8, "WAVEfmt ");
  label(36, "data");
  for (const [pos, value] of [
    [4, bytes.length - 8],
    [16, 16],
    [24, 16000],
    [28, 32000],
    [40, pcm.byteLength],
  ])
    view.setUint32(pos, value, true);
  for (const [pos, value] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(pos, value, true);
  bytes.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), 44);
  return bytes;
}
// Keep the fractional sample position across callbacks, including 44.1 kHz input.
export class MinuteWriter {
  constructor(seal, send) {
    this.seal = seal;
    this.send = send;
    this.chunk = new Int16Array(960000);
    this.used = 0;
    this.samples = 0;
    this.phase = 0;
  }
  push(input, rate, channels) {
    if (!(rate > 0 && channels > 0)) return;
    const out = new Int16Array(
      Math.ceil((input.length * 16000) / (channels * rate)) + 1,
    );
    let n = 0;
    for (let i = 0; i < input.length; i += channels) {
      this.phase += 16000;
      while (this.phase >= rate) {
        out[n++] = input[i];
        this.phase -= rate;
      }
    }
    this.send(out.slice(0, n).buffer);
    let i = 0;
    while (i < n) {
      const count = Math.min(n - i, this.chunk.length - this.used);
      this.chunk.set(out.subarray(i, i + count), this.used);
      this.used += count;
      this.samples += count;
      i += count;
      if (this.used === this.chunk.length) this.flush();
    }
  }
  flush() {
    if (!this.used) return;
    const startMs = Math.floor((this.samples - this.used) / 16);
    this.seal(
      wav(this.chunk.subarray(0, this.used)),
      startMs,
      Math.max(1, Math.floor(this.samples / 16) - startMs),
    );
    this.used = 0;
  }
}
