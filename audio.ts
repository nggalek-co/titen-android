import { File, Paths } from "expo-file-system";
export async function save(uri, id) {
  const dest = new File(Paths.document, id + ".m4a");
  new File(uri).move(dest);
  return dest.uri;
}
export async function load(uri) {
  return uri;
}
export async function remove(uri) {
  const file = new File(uri);
  if (file.exists) file.delete();
}
export function release() {}
export async function discard(uri) {
  if (uri) await remove(uri);
}
