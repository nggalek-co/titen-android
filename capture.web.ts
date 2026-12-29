import { useRef } from "react";
import { get, set, del } from "idb-keyval";
export function useCapture(onBuffer) {
  const ref = useRef();
  ref.current ??= {
    async start() {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      try {
        const context = (this.context = new AudioContext());
        await context.resume();
        const source = context.createMediaStreamSource(this.mic);
        const processor = (this.processor = context.createScriptProcessor(
          4096,
          1,
          1,
        ));
        processor.onaudioprocess = (e) => {
          const input = e.inputBuffer.getChannelData(0);
          onBuffer(
            Int16Array.from(input, (v) =>
              Math.round(Math.max(-1, Math.min(1, v)) * 32767),
            ),
            context.sampleRate,
            1,
          );
        };
        source.connect(processor);
        processor.connect(context.destination);
      } catch (e) {
        this.stop();
        throw e;
      }
    },
    stop() {
      this.mic?.getTracks().forEach((t) => t.stop());
      if (this.processor) this.processor.onaudioprocess = null;
      this.context?.close().catch(() => {});
    },
  };
  return ref.current;
}
export const storePart = (id, data) => set(id, data);
export const readPart = (id) => get(id);
export const removePart = (id) => del(id);
export async function partURL(id) {
  return URL.createObjectURL(
    new Blob([await readPart(id)], { type: "audio/wav" }),
  );
}
