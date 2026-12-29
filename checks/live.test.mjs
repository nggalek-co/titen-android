import test from "node:test";
import assert from "node:assert/strict";
import { Live, Replay, renewAt } from "../live.mjs";
import { MinuteWriter } from "../pcm.mjs";
const url = "wss://stt-rt.soniox.com/transcribe-websocket";
function grant(id) {
  return {
    sessionId: id,
    meetingId: "same",
    reservationId: "r",
    model: "stt-rt-v6",
    temporaryApiKey: "mock",
    maxSessionDurationSeconds: 18000,
    expiresAt: new Date(Date.now() + 30000).toISOString(),
    wsUrl: url,
  };
}
function harness(t) {
  t.mock.timers.enable({
    apis: ["Date", "setTimeout", "setInterval"],
    now: 1000000,
  });
  const sockets = [],
    calls = [],
    lines = [],
    ends = [],
    batch = [];
  const live = new Live({
    request: async (path, body) => {
      calls.push({ path, body });
      return grant("next");
    },
    socket: () => {
      const ws = {
        frames: [],
        send(f) {
          this.frames.push(f);
        },
        close() {},
        emit(payload) {
          this.onmessage({ data: JSON.stringify(payload) });
        },
      };
      sockets.push(ws);
      return ws;
    },
    status() {},
    preview() {},
    onMeeting() {},
    pendingEnd: (id) => ends.push(id),
    final: (s) => lines.push(s),
    onBatch: (at) => batch.push(at),
  });
  live.install(grant("first"));
  sockets[0].onopen();
  return { live, sockets, lines, ends, calls, batch };
}
test("renewal crosses five hours without resetting meeting, sequence or time", async (t) => {
  const { live, sockets, calls, lines, ends } = harness(t);
  const g = grant("first");
  assert.equal(renewAt(g, Date.now(), 0) - Date.now(), 17940000);
  assert.throws(() => renewAt({ ...g, maxSessionDurationSeconds: 18001 }));
  const packet = {
    tokens: [{ text: "satu", start_ms: 0, end_ms: 120, is_final: true }],
  };
  sockets[0].emit(packet);
  live.total = 17910000;
  t.mock.timers.tick(17940001);
  await Promise.resolve();
  assert.equal(
    calls.find((c) => c.path === "transcription-sessions").body.meetingId,
    "same",
  );
  sockets[1].onopen();
  sockets[0].emit({ finished: true });
  assert.deepEqual(ends, ["first"]);
  t.mock.timers.tick(92000);
  sockets[1].emit({
    ...packet,
    tokens: [{ ...packet.tokens[0], start_ms: 92000, end_ms: 92120 }],
  });
  assert.deepEqual(
    lines.map((s) => [s.seq, s.startMs]),
    [
      [1, 0],
      [2, 18002000],
    ],
  );
});
test("reconnect replays only unacknowledged frames and ignores duplicate responses", (t) => {
  const { live, sockets, lines, batch } = harness(t);
  sockets[0].emit({
    type: "reconnect",
    reconnect_token: "one",
    reconnect_url: url + "?reconnect=true",
  });
  const event = { seq: 1, tokens: [{ text: "ok", is_final: true }] };
  sockets[0].emit(event);
  live.push(new Uint8Array([1]).buffer);
  live.push(new Uint8Array([2]).buffer);
  sockets[0].onclose();
  live.push(new Uint8Array([3]).buffer);
  t.mock.timers.tick(300);
  sockets[1].onopen();
  assert.equal(JSON.parse(sockets[1].frames[0]).last_seq, 1);
  sockets[1].emit({
    type: "reconnected",
    reconnect_token: "two",
    last_request: 1,
  });
  sockets[1].emit(event);
  assert.deepEqual(
    sockets[1].frames.slice(1).map((f) => new Uint8Array(f)[0]),
    [2, 3],
  );
  assert.equal(lines.length, 1);
  assert.equal(batch.length, 0);
});
test("unreachable socket falls back once at the confirmed audio boundary", (t) => {
  const { live, sockets, batch } = harness(t);
  sockets[0].emit({
    type: "reconnect",
    reconnect_token: "one",
    reconnect_url: url + "?reconnect=true",
  });
  live.push(new ArrayBuffer(32000));
  sockets[0].emit({ final_audio_proc_ms: 800 });
  sockets[0].onerror();
  for (let i = 0; i < 110; i++) t.mock.timers.tick(100);
  assert.deepEqual(batch, [800]);
  const q = new Replay();
  assert.throws(() => q.ack(1));
  assert.throws(() => q.add(new ArrayBuffer(4194305)));
});
test("PCM seals through hour five and preserves final short part", () => {
  const parts = [];
  const writer = new MinuteWriter(
    (bytes, start, ms) => parts.push([bytes.length, start, ms]),
    () => {},
  );
  writer.samples = 5 * 3600 * 16000 - 960000;
  for (let i = 0; i < 61; i++) writer.push(new Int16Array(44100), 44100, 1);
  writer.flush();
  assert.deepEqual(parts, [
    [1920044, 17940000, 60000],
    [32044, 18000000, 1000],
  ]);
});
test("Titen ten-minute grants continue beyond five hours with one transient renewal failure", async (t) => {
  const { live, sockets, lines } = harness(t);
  let count = 0;
  live.request = async (path, body) => {
    if (path === "heartbeat") return { ok: true };
    assert.equal(body.meetingId, "same");
    if (++count === 2) throw Object.assign(Error(), { status: 409 });
    return { ...grant("grant" + count), maxSessionDurationSeconds: 600 };
  };
  for (let i = 1; i <= 40; i++) {
    const old = live.current;
    live.total = i * 480000;
    await live.rotate(old);
    if (i === 2) {
      assert.equal(live.current, old);
      t.mock.timers.tick(2500);
      await Promise.resolve();
    }
    sockets.at(-1).onopen();
    old.ws.emit({ finished: true });
    sockets
      .at(-1)
      .emit({
        tokens: [{ text: "t", is_final: true, start_ms: 0, end_ms: 1 }],
      });
  }
  assert.equal(lines.at(-1).startMs, 19200000);
  assert.equal(lines.at(-1).seq, 40);
  assert.equal(live.sessions.length, 1);
});
test("stop during network outage keeps unconfirmed tail for recovery", async (t) => {
  const { live, sockets, batch } = harness(t);
  sockets[0].emit({
    type: "reconnect",
    reconnect_token: "mock",
    reconnect_url: url + "?reconnect=true",
  });
  live.push(new ArrayBuffer(32000));
  sockets[0].onclose();
  await live.close();
  assert.deepEqual(batch, [0]);
});
