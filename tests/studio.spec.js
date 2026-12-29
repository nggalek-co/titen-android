const { test, expect } = require("@playwright/test");
test("audio survives reload and can be played and deleted", async ({
  page: p,
}) => {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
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
  await p.addInitScript(() => {
    window.webkitSpeechRecognition = class extends EventTarget {
      start() {
        window.rec = this;
      }
      stop() {
        this.dispatchEvent(new Event("end"));
      }
    };
  });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const say = (text) =>
    p.evaluate(
      (transcript) =>
        window.rec.dispatchEvent(
          Object.assign(new Event("result"), {
            resultIndex: 0,
            results: [
              Object.assign([{ transcript, confidence: 1 }], { isFinal: true }),
            ],
          }),
        ),
      text,
    );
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
  await p.goto("/");
  await p.getByText("Pengaturan").click();
  await p.getByText("Tes mikrofon", { exact: true }).click();
  await p.getByText(/Hentikan tes .*00:00:01/).click();
  await p.getByText("Putar sampel").click();
  await p.getByText("Jeda", { exact: true }).waitFor();
  await p.getByText("Riwayat", { exact: true }).click();
  await expect(p.getByText("Belum ada rapat tersimpan.")).toBeVisible();
});
