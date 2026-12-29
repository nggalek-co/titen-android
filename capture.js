import { useAudioStream } from "expo-audio";
import { File, Paths } from "expo-file-system";
export function useCapture(onBuffer) {
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
    onBuffer: ({ data, sampleRate, channels }) =>
      onBuffer(new Int16Array(data), sampleRate, channels),
  });
  return stream;
}
const file = (id) => new File(Paths.document, id + ".wav");
export async function storePart(id, data) {
  file(id).write(data);
}
export function readPart(id) {
  return file(id).bytes();
}
export async function removePart(id) {
  if (file(id).exists) file(id).delete();
}
export async function partURL(id) {
  return file(id).uri;
}
