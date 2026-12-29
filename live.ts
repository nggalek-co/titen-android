const endpoint = "wss://stt-rt.soniox.com/transcribe-websocket";
export function renewAt(g, now = Date.now(), random = Math.random()) {
  const limit = g.maxSessionDurationSeconds,
    expires = Date.parse(g.expiresAt);
  if (
    !g.sessionId ||
    !g.meetingId ||
    !g.reservationId ||
    g.wsUrl !== endpoint ||
    !g.temporaryApiKey ||
    !["stt-rt-v5", "stt-rt-v6"].includes(g.model) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 18000 ||
    !(expires > now && expires <= now + 3600000)
  )
    throw Error("Sesi transkripsi tidak valid");
  return expires + 1000 * limit - Math.min(90000 + 30000 * random, limit * 800);
}
export class Replay {
  frames = [];
  sent = 0;
  acked = 0;
  bytes = 0;
  add(frame) {
    if (
      this.bytes + (frame.byteLength ?? frame.length) > 4194304 ||
      this.frames.length >= 10000
    )
      throw Error("Audio backlog");
    this.frames.push(frame);
    this.sent++;
    this.bytes += frame.byteLength ?? frame.length;
  }
  ack(n) {
    if (!Number.isInteger(n) || n < this.acked || n > this.sent)
      throw Error("Invalid acknowledgement");
    for (const f of this.frames.splice(0, n - this.acked))
      this.bytes -= f.byteLength ?? f.length;
    this.acked = n;
  }
}
export class Live {
  constructor(options) {
    Object.assign(this, options);
    this.total = 0;
    this.seq = 0;
    this.sessions = [];
    this.confirmed = 0;
    this.buffer = [];
    this.bufferSize = 0;
  }
  async begin() {
    try {
      const grant = await this.request("transcription-sessions", {
        clientTag: this.id,
      });
      if (this.closed || this.batch) return this.end(grant);
      try {
        this.install(grant);
      } catch (error) {
        if (grant.sessionId) await this.end(grant);
        throw Object.assign(error, { invalid: true });
      }
    } catch (e) {
      if (e.invalid || (e.status && e.status < 500 && e.status !== 429)) {
        if (e.status === 402)
          e.message = "Saldo tidak cukup untuk memulai transkripsi.";
        if ([401, 403].includes(e.status))
          e.message = "Periksa akun Titen dan masuk kembali.";
        throw e;
      }
      this.fallback(e);
    }
  }
  end(g) {
    return this.request(
      "transcription-sessions/" + encodeURIComponent(g.sessionId) + "/end",
      {},
    ).catch(() => this.pendingEnd(g.sessionId));
  }
  install(g) {
    const at = renewAt(g);
    if (this.meetingId && g.meetingId !== this.meetingId)
      throw Error("Meeting mismatch");
    this.meetingId = g.meetingId;
    this.onMeeting(g.meetingId, g.sessionId);
    const s = {
      g,
      offset: this.total,
      queue: new Replay(),
      last: 0,
      ready: false,
      sent: 0,
    };
    this.current = s;
    this.sessions.push(s);
    s.rotate = setTimeout(() => this.rotate(s), Math.max(0, at - Date.now()));
    s.pulse = setInterval(() => this.pulse(s), 5000);
    this.connect(s, false);
  }
  async rotate(s) {
    if (this.closed || s !== this.current) return;
    try {
      const g = await this.request("transcription-sessions", {
        meetingId: this.meetingId,
        clientTag: "",
      });
      if (s !== this.current || this.closed) return this.end(g);
      this.install(g);
      this.drain(s);
    } catch (e) {
      if (s !== this.current || this.closed) return;
      if (
        Date.now() + 5000 <
          Date.parse(s.g.expiresAt) + 1000 * s.g.maxSessionDurationSeconds &&
        (!e.status || e.status >= 500 || e.status === 429 || e.status === 409)
      )
        s.rotate = setTimeout(() => this.rotate(s), 2500);
      else this.fallback(e);
    }
  }
  connect(s, retry) {
    if (s.done || s.draining) return;
    let ws;
    try {
      ws = s.ws = this.socket(retry ? s.url : endpoint, s.g.temporaryApiKey);
    } catch {
      return this.fallback();
    }
    const fail = () => {
      if (s.ws !== ws || s.done) return;
      s.ws = null;
      s.ready = false;
      clearTimeout(s.timeout);
      ws.close();
      if (s.draining) return this.incomplete(s);
      if (!s.token) return this.fallback();
      s.until ??= Date.now() + 10000;
      if (Date.now() >= s.until) return this.fallback();
      this.status("Menghubungkan ulang · rekaman tetap berjalan");
      s.retry = setTimeout(() => {
        if (Date.now() >= s.until) this.fallback();
        else this.connect(s, true);
      }, 300);
    };
    s.fail = fail;
    s.timeout = setTimeout(
      fail,
      retry ? Math.min(5000, s.until - Date.now()) : 10000,
    );
    ws.onclose = ws.onerror = fail;
    ws.onopen = () => {
      if (s.ws !== ws || s.done) return;
      if (retry) {
        ws.send(
          JSON.stringify({
            type: "reconnect",
            reconnect_token: s.token,
            last_seq: s.last,
          }),
        );
        return;
      }
      const cfg = s.g.transcriptionConfig;
      ws.send(
        JSON.stringify({
          model: s.g.model,
          audio_format: "pcm_s16le",
          sample_rate: 16000,
          num_channels: 1,
          enable_speaker_diarization: true,
          enable_endpoint_detection: true,
          enable_reconnect: s.g.model === "stt-rt-v6" || undefined,
          language_hints: cfg?.languageHints?.length
            ? cfg.languageHints
            : [this.lang],
          context: cfg?.vocabularyTerms?.length
            ? { terms: cfg.vocabularyTerms }
            : undefined,
        }),
      );
      this.ready(s);
    };
    ws.onmessage = ({ data }) => {
      if (s.ws !== ws || s.done) return;
      try {
        const e = JSON.parse(data);
        if (e.error_code) return fail();
        if (e.type === "reconnect") {
          if (
            !e.reconnect_token ||
            !e.reconnect_url?.startsWith(endpoint + "?") ||
            new URL(e.reconnect_url).searchParams.get("reconnect") !== "true"
          )
            return fail();
          s.url = e.reconnect_url;
          s.token = e.reconnect_token;
          return;
        }
        if (e.type === "reconnected") {
          if (!retry || !e.reconnect_token || s.ready) return fail();
          s.queue.ack(e.last_request);
          s.token = e.reconnect_token;
          this.ready(s);
          return;
        }
        if (e.type === "pong") {
          if (s.ping && e.id === s.ping.id) {
            s.queue.ack(s.ping.n);
            s.ping = null;
          }
          return;
        }
        if (s.token && Number.isInteger(e.seq)) {
          if (e.seq <= s.last) return;
          if (e.seq !== s.last + 1) return fail();
          s.last = e.seq;
        }
        if (e.tokens) this.tokens(s, e.tokens);
        if (Number.isFinite(e.final_audio_proc_ms))
          this.confirmed = Math.max(
            this.confirmed,
            s.offset + Math.min(s.sent, e.final_audio_proc_ms),
          );
        if (e.finished) {
          if (s.draining) this.dispose(s);
          else fail();
        }
      } catch {
        fail();
      }
    };
  }
  tokens(s, tokens) {
    let draft = "",
      group;
    const emit = () => {
      if (group?.text.trim())
        this.final(
          { ...group, seq: ++this.seq, text: group.text.trim() },
          s.g.sessionId,
        );
    };
    for (const t of tokens) {
      if (!t.text || ["<end>", "<fin>"].includes(t.text)) continue;
      if (!t.is_final) {
        draft += t.text;
        continue;
      }
      const speaker = t.speaker == null ? undefined : String(t.speaker);
      if (!group || group.speaker !== speaker) {
        emit();
        group = {
          speaker,
          text: "",
          startMs: Math.floor(s.offset + (t.start_ms ?? 0)),
        };
      }
      group.text += t.text;
      group.endMs = Math.max(
        group.startMs,
        Math.floor(s.offset + (t.end_ms ?? t.start_ms ?? 0)),
      );
    }
    emit();
    if (s === this.current) this.preview(draft);
  }
  ready(s) {
    clearTimeout(s.timeout);
    s.ready = true;
    s.ping = null;
    s.until = null;
    for (const f of s.queue.frames) s.ws.send(f);
    this.status("Transkripsi terhubung");
    const backlog = this.buffer;
    this.buffer = [];
    this.bufferSize = 0;
    for (const f of backlog) this.push(f);
  }
  push(frame) {
    if (this.batch || this.closed) return;
    const s = this.current;
    if (!s) {
      this.buffer.push(frame);
      this.bufferSize += frame.byteLength;
      if (this.bufferSize > 4194304) this.fallback();
      return;
    }
    try {
      if (s.g.model === "stt-rt-v6" || !s.ready) s.queue.add(frame);
      s.sent += frame.byteLength / 32;
      this.total += frame.byteLength / 32;
      if (s.ready) s.ws.send(frame);
    } catch {
      this.fallback();
    }
  }
  pulse(s) {
    if (s.ready && s.token) {
      if (s.ping) return s.fail();
      s.ping = { id: (s.pingId ?? 0) + 1, n: s.queue.sent };
      s.pingId = s.ping.id;
      try {
        s.ws.send(JSON.stringify({ type: "ping", id: s.ping.id }));
      } catch {
        return s.fail();
      }
    }
    if (s.ready && s.sent === s.lastSent) {
      const frame = JSON.stringify({ type: "keepalive" });
      try {
        if (s.g.model === "stt-rt-v6") s.queue.add(frame);
        s.ws.send(frame);
      } catch {
        return s.fail();
      }
    }
    s.lastSent = s.sent;
    if (!s.beating) {
      s.beating = true;
      this.request("heartbeat", { sessionId: s.g.sessionId })
        .then((r) => {
          if (r.ok === false && s === this.current) this.fallback();
        })
        .catch((e) => {
          if ([401, 402, 403].includes(e.status) && s === this.current)
            this.fallback(e);
        })
        .finally(() => {
          s.beating = false;
        });
    }
  }
  incomplete(s) {
    if (!this.batch && s.sent > 0) {
      if (!this.closed) return this.fallback();
      this.batch = true;
      this.onBatch(Math.floor(this.confirmed));
    }
    this.dispose(s);
  }
  drain(s) {
    if (s.done || s.draining) return;
    s.draining = true;
    clearInterval(s.pulse);
    clearTimeout(s.rotate);
    clearTimeout(s.retry);
    if (!s.ready) return this.incomplete(s);
    s.finish = setTimeout(() => this.incomplete(s), 3000);
    try {
      s.ws.send("");
    } catch {
      this.incomplete(s);
    }
  }
  dispose(s) {
    if (s.done) return;
    s.done = true;
    clearInterval(s.pulse);
    for (const timer of [s.rotate, s.retry, s.timeout, s.finish])
      clearTimeout(timer);
    s.ws?.close();
    s.queue = new Replay();
    this.pendingEnd(s.g.sessionId);
    this.sessions = this.sessions.filter((x) => x !== s);
    if (!this.sessions.length) this.resolve?.();
  }
  fallback(e) {
    if (this.batch || this.closed) return;
    this.batch = true;
    this.current = null;
    this.buffer = [];
    for (const s of this.sessions.slice()) this.dispose(s);
    this.onBatch(Math.floor(this.confirmed), e);
  }
  close() {
    if (!this.current && !this.batch && this.bufferSize) this.fallback();
    this.closed = true;
    this.current = null;
    if (!this.sessions.length) return Promise.resolve();
    return new Promise((resolve) => {
      this.resolve = resolve;
      for (const s of this.sessions.slice()) this.drain(s);
    });
  }
}
