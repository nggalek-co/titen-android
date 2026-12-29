import Storage from "@react-native-async-storage/async-storage";
// Split large histories below Android's per-row limit. Publish the new manifest last.
export async function loadHistory() {
  const raw = await Storage.getItem("meetings");
  const data = JSON.parse(raw || "[]");
  if (Array.isArray(data)) return data;
  const rows = await Storage.multiGet(data.keys);
  if (rows.some(([, v]) => v == null)) throw Error("Riwayat tidak lengkap");
  return JSON.parse(rows.map(([, v]) => v).join(""));
}
export async function saveHistory(items) {
  const old = JSON.parse((await Storage.getItem("meetings")) || "[]");
  const value = JSON.stringify(items);
  const prefix = old.prefix === "history-a" ? "history-b" : "history-a";
  const chunks = [];
  for (let i = 0; i < value.length;) {
    let end = Math.min(i + 100000, value.length);
    if (/[\uD800-\uDBFF]/.test(value[end - 1])) end--;
    chunks.push([prefix + chunks.length, value.slice(i, end)]);
    i = end;
  }
  await Storage.multiSet(chunks);
  await Storage.setItem(
    "meetings",
    JSON.stringify({ prefix, keys: chunks.map(([k]) => k) }),
  );
  if (old.keys && !Array.isArray(old)) await Storage.multiRemove(old.keys);
}
