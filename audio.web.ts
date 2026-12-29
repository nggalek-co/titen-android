import { get, set, del } from "idb-keyval";
export async function save(uri, id) {
  await set(id, await (await fetch(uri)).blob());
  URL.revokeObjectURL(uri);
  return id;
}
export async function load(id) {
  return URL.createObjectURL(await get(id));
}
export const remove = del;
export function release(uri) {
  URL.revokeObjectURL(uri);
}
export async function discard(uri) {
  if (uri) release(uri);
}
