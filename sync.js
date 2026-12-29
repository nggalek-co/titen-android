import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import { api } from "./account";
import { readPart } from "./capture";
import { wav } from "./pcm.mjs";

export const fingerprint = (token) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
export function covered(parts, ranges, from) {
  const sorted = [...ranges].sort((a, b) => a.startMs - b.startMs);
  return parts.every((p) => {
    let cursor = Math.max(from, p.startMs);
    for (const r of sorted)
      if (r.startMs <= cursor) cursor = Math.max(cursor, r.endMs);
    return cursor >= p.startMs + p.durationMs;
  });
}
async function upload(m, p, token) {
  const startMs = Math.max(m.from, p.startMs);
  const durationMs = p.startMs + p.durationMs - startMs;
  if (durationMs <= 0) return;
  const data = await readPart(p.key);
  const bytes =
    startMs === p.startMs
      ? data
      : wav(data.subarray(44 + (startMs - p.startMs) * 32));
  const hash = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes);
  const checksum = Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const reg = await api("audio-chunks", token, {
    meetingId: m.cloud,
    chunkIndex: p.index,
    startMs,
    durationMs,
    format: "wav",
    sizeBytes: bytes.length,
    checksum,
    consent: true,
  });
  if (reg.stored) return;
  const url = new URL(reg.uploadUrl);
  if (
    url.protocol !== "https:" ||
    !(
      url.hostname === "titen.nggalek.co" ||
      url.hostname.endsWith(".r2.cloudflarestorage.com")
    )
  )
    throw Error("Tujuan unggahan tidak valid");
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const r = await fetch(
      Platform.OS === "web" &&
        url.origin === "https://titen.nggalek.co" &&
        url.pathname === "/api/audio/object"
        ? url.pathname + url.search
        : url.href,
      {
        method: "PUT",
        body: bytes,
        signal: controller.signal,
        redirect: "error",
        credentials: "omit",
      },
    );
    if (!r.ok) throw Error("Unggahan gagal");
  } finally {
    clearTimeout(timeout);
  }
  await api(
    "audio-chunks/" + encodeURIComponent(reg.chunkId) + "/uploaded",
    token,
    {},
  );
}
// Acknowledgements and close requests survive process restarts. Never replay across device logins.
export async function sync(m, token, save) {
  if (m.blocked || !token || !m.owner || m.owner !== (await fingerprint(token)))
    return;
  while (m.outbox.length) {
    const sessionId = m.outbox[0].sessionId;
    const segments = [];
    for (const { sessionId: id, ...segment } of m.outbox) {
      if (id !== sessionId || segments.length === 50) break;
      segments.push(segment);
    }
    await api("heartbeat", token, { sessionId, segments });
    m.outbox.splice(0, segments.length);
    save();
  }
  while (m.ending.length) {
    await api(
      "transcription-sessions/" + encodeURIComponent(m.ending[0]) + "/end",
      token,
      {},
    );
    m.ending.shift();
    save();
  }
  if (m.from == null) {
    if (m.stopped) {
      m.pending = false;
      save();
    }
    return;
  }
  if (!m.cloud) {
    m.cloud = Crypto.randomUUID();
    save();
  }
  if (!m.registered) {
    const result = await api("meetings", token, {
      meetingId: m.cloud,
      title: m.title.slice(0, 200),
    });
    if (result.meetingId !== m.cloud) throw Error("ID rapat tidak cocok");
    m.registered = true;
    save();
  }
  for (const part of m.parts) {
    if (!part.uploaded) {
      await upload(m, part, token);
      part.uploaded = true;
      save();
    }
  }
  if (m.stopped && !m.ended) {
    await api(
      "meetings",
      token,
      { meetingId: m.cloud, recoveryPending: false },
      "PATCH",
    );
    m.ended = true;
    save();
  }
  if (!m.parts.length) {
    if (m.stopped) {
      m.pending = false;
      save();
    }
    return;
  }
  const result = await api(
    "meetings?meetingId=" + encodeURIComponent(m.cloud),
    token,
  );
  if (result.segments?.length)
    m.lines = result.segments.map((s) => ({
      ...s,
      t: Math.floor(s.startMs / 1000),
    }));
  m.pending = !(
    m.ended &&
    !result.pending &&
    !result.failed &&
    covered(m.parts, result.completedRanges || [], m.from)
  );
  save();
}
