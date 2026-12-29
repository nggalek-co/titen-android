const { test, expect } = require("@playwright/test");
async function signed(p) {
  await p.addInitScript(() =>
    sessionStorage.setItem("titen.device.v1", "mock"),
  );
  await p.route("**/api/heartbeat", (r) =>
    r.fulfill({ json: { minutesLeft: 10, ok: true } }),
  );
}
test("audio survives reload and can be played and deleted", async ({
  page: p,
}) => {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  await signed(p);
  await p.goto("/");
  await click("Pengaturan");
  await p.getByRole("switch").click();
  await click("Rekam");
  await p.getByPlaceholder("Judul rapat").fill("Rapat tes");
  await click("Mulai merekam");
  await p.getByText("00:00:01").waitFor();
  await click("Jeda");
  await click("Lanjutkan");
  await p.getByText("00:00:02").waitFor();
  await click("Selesai");
  await p.getByText("Putar audio").waitFor();
  await p.reload();
  await click("Riwayat");
  await click("Rapat tes");
  await click("Putar audio");
  await p.getByText("Jeda", { exact: true }).waitFor();
  await click("Hapus rapat");
  await click("Ya, hapus");
  await expect(p.getByText("Belum ada rapat tersimpan.")).toBeVisible();
});
test("speech events produce searchable, exportable final segments", async ({
  page: p,
}) => {
  await signed(p);
  await p.route("**/api/transcription-sessions", (r) =>
    r.fulfill({
      json: {
        meetingId: "meeting",
        sessionId: "session",
        reservationId: "reserve",
        temporaryApiKey: "test",
        wsUrl: "wss://stt-rt.soniox.com/transcribe-websocket",
        model: "stt-rt-v6",
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        maxSessionDurationSeconds: 18000,
      },
    }),
  );
  await p.route("**/api/transcription-sessions/session/end", (r) =>
    r.fulfill({ json: {} }),
  );
  await p.addInitScript(() => {
    window.WebSocket = class {
      constructor() {
        window.rec = this;
        setTimeout(() => this.onopen(), 0);
      }
      close() {}
      send(data) {
        if (data === "")
          this.onmessage({ data: JSON.stringify({ finished: true }) });
      }
    };
  });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const say = async (text) => {
    await p.waitForFunction(() => !!window.rec);
    await p.evaluate(
      (text) =>
        window.rec.onmessage({
          data: JSON.stringify({
            tokens: [{ text, is_final: true, start_ms: 0, end_ms: 100 }],
          }),
        }),
      text,
    );
  };
  await p.goto("/");
  await p.getByPlaceholder("Judul rapat").fill("Tim");
  await click("Mulai merekam");
  await p.getByText("Jeda", { exact: true }).waitFor();
  await say("Selamat pagi");
  await click("Jeda");
  await click("Lanjutkan");
  await p.getByText("Jeda", { exact: true }).waitFor();
  await say("Agenda kedua");
  await click("Selesai");
  await expect(p.getByText("Selamat pagi")).toHaveCount(1);
  await p.reload();
  await click("Riwayat");
  await p.getByPlaceholder("Cari rapat dan transkrip").fill("agenda");
  await click("Tim");
  const download = p.waitForEvent("download");
  await click("Unduh TXT");
  const body = require("node:fs").readFileSync(
    await (await download).path(),
    "utf8",
  );
  expect(body).toMatch(/Selamat pagi\n.*Agenda kedua/);
});
test("microphone sample is temporary", async ({ page: p }) => {
  await signed(p);
  await p.goto("/");
  await p.getByText("Pengaturan").click();
  await p.getByText("Tes mikrofon", { exact: true }).click();
  await p.getByText(/Hentikan tes .*00:00:01/).click();
  await p.getByText("Putar sampel").click();
  await p.getByText("Jeda", { exact: true }).waitFor();
  await p.getByText("Riwayat", { exact: true }).click();
  await expect(p.getByText("Belum ada rapat tersimpan.")).toBeVisible();
});
test("guest, approval, low credit, interrupted probe, rejected token", async ({
  page: p,
}) => {
  let status = 200,
    minutesLeft = 9;
  await p.route("**/api/device/codes", (r) =>
    r.fulfill({
      json: {
        code: "TEST",
        verifyUrl: "https://titen.nggalek.co/device?code=TEST",
        expiresInSeconds: 30,
      },
    }),
  );
  await p
    .context()
    .route("https://titen.nggalek.co/device**", (r) =>
      r.fulfill({ body: "test" }),
    );
  await p.route("**/api/device/token", (r) =>
    r.fulfill({ json: { token: "test" } }),
  );
  await p.route("**/api/heartbeat", (r) =>
    r.fulfill({ status, json: { minutesLeft } }),
  );
  await p.goto("/");
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  await expect(p.getByText("Masuk ke Titen")).toBeVisible();
  await expect(p.getByText(/Studio rapat|Riwayat|Pengaturan/)).toHaveCount(0);
  await click("Masuk lewat browser");
  await expect(p.getByText("TEST")).toBeVisible();
  await expect(p.getByText(/Studio rapat|Riwayat|Pengaturan/)).toHaveCount(0);
  const start = p.getByRole("button", { name: "Mulai merekam" });
  await expect(start).toBeDisabled();
  minutesLeft = 10;
  await click("9 menit");
  await expect(start).toBeEnabled();
  status = 503;
  await click("10 menit");
  await expect(p.getByText("Server bermasalah", { exact: true })).toBeVisible();
  await expect(start).toBeEnabled();
  status = 401;
  await click("Server bermasalah");
  await expect(p.getByText("Masuk lewat browser")).toBeVisible();
  expect(
    await p.evaluate(() => sessionStorage.getItem("titen.device.v1")),
  ).toBeNull();
});
test("offline capture retries the same WAV only under the original device token", async ({
  page: p,
}) => {
  let online = false,
    registered = 0,
    puts = 0,
    finished = 0,
    part;
  await p.addInitScript(() => {
    if (!sessionStorage.getItem("titen.device.v1"))
      sessionStorage.setItem("titen.device.v1", "original");
  });
  await p.route("**/api/**", async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      path = u.pathname;
    if (path === "/api/heartbeat")
      return r.fulfill({ json: { minutesLeft: 20 } });
    if (!online) return r.abort();
    if (path === "/api/meetings" && req.method() === "POST") {
      registered++;
      return r.fulfill({ json: { meetingId: req.postDataJSON().meetingId } });
    }
    if (path === "/api/audio-chunks") {
      part = req.postDataJSON();
      return r.fulfill({
        json: {
          chunkId: "part",
          uploadUrl: "https://titen.nggalek.co/api/audio/object?key=fake",
        },
      });
    }
    if (path === "/api/audio/object") {
      puts++;
      expect(req.postDataBuffer().subarray(0, 4).toString()).toBe("RIFF");
      expect(req.headers().authorization).toBeUndefined();
      return r.fulfill({ body: "" });
    }
    if (path === "/api/meetings" && req.method() === "GET") {
      finished++;
      return r.fulfill({
        json: {
          completedRanges: [{ startMs: 0, endMs: part.durationMs }],
          pending: 0,
          failed: 0,
          segments: [{ startMs: 0, text: "Transkrip pulih" }],
        },
      });
    }
    return r.fulfill({ json: {} });
  });
  await p.goto("/");
  await p.getByText("Mulai merekam").click();
  await p.getByText("00:00:01").waitFor();
  await p.getByText("Selesai", { exact: true }).click();
  await p.getByText("Putar audio").waitFor();
  await p.waitForFunction(
    () =>
      localStorage.getItem("meetings") &&
      JSON.parse(localStorage.getItem("meetings")).keys.some((k) =>
        localStorage.getItem(k)?.includes('"stopped":true'),
      ),
  );
  online = true;
  await p.evaluate(() => sessionStorage.setItem("titen.device.v1", "other"));
  await p.reload();
  await p.getByText("20 menit").waitFor();
  expect(registered).toBe(0);
  await p.evaluate(() => sessionStorage.setItem("titen.device.v1", "original"));
  await p.reload();
  await expect.poll(() => finished).toBe(1);
  expect(registered).toBe(1);
  expect(puts).toBe(1);
  await p.getByText("Riwayat", { exact: true }).click();
  await p.getByPlaceholder("Cari rapat dan transkrip").fill("pulih");
  await expect(p.getByText("1 segmen")).toBeVisible();
});
test("settings keep the selected language legible and the dock outside scrolling content", async ({
  page: p,
}) => {
  await signed(p);
  await p.goto("/");
  const settings = p.getByText("Pengaturan", { exact: true });
  await settings.click();
  const english = p.getByRole("tab", { name: "English" });
  await english.click();
  await expect(english).toHaveAttribute("aria-selected", "true");
  await expect(english).toHaveCSS("background-color", "rgb(0, 103, 207)");
  const dock = settings.last();
  const first = await dock.boundingBox();
  const note = p.getByText(/Rekaman audio saja tetap/);
  await note.scrollIntoViewIfNeeded();
  const last = await note.boundingBox();
  expect((await dock.boundingBox()).y).toBe(first.y);
  expect(last.y + last.height).toBeLessThan(first.y - 20);
});
test("session admission denied after a successful check never starts recording", async ({
  page: p,
}) => {
  await signed(p);
  await p.route("**/api/transcription-sessions", (r) =>
    r.fulfill({ status: 402, json: {} }),
  );
  await p.goto("/");
  await p.getByText("Mulai merekam").click();
  await expect(
    p.getByText("Saldo tidak cukup untuk memulai transkripsi."),
  ).toBeVisible();
  await expect(p.getByText("Selesai", { exact: true })).toHaveCount(0);
});
