import "./global.css";
import { registerRootComponent } from "expo";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  StatusBar,
  ScrollView,
  TextInput,
  Pressable,
  Switch,
  Share,
  Platform,
  Linking,
  Image,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  Mic,
  History,
  Settings2,
  Pause,
  Play,
  Square,
  ChevronRight,
  ArrowLeft,
  Copy,
  Trash2,
  Share2,
  AudioLines,
} from "lucide-react-native";
import { Button } from "./ui/button";
import { Text } from "./ui/text";
import Storage from "@react-native-async-storage/async-storage";
import {
  ExpoSpeechRecognitionModule as speech,
  useSpeechRecognitionEvent as listen,
} from "expo-speech-recognition";
import {
  useAudioRecorder,
  useAudioPlayer,
  useAudioPlayerStatus,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { setStringAsync } from "expo-clipboard";
import * as audio from "./audio";
const green = "#006953",
  muted = "#647972";
const tabs = ["Rekam", "Riwayat", "Pengaturan"];
const time = (s) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
const date = (id) =>
  new Date(Number(id)).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const card = {
  backgroundColor: "white",
  borderRadius: 22,
  padding: 18,
  gap: 14,
  borderWidth: 1,
  borderColor: "#e1e9e4",
};
const row = { flexDirection: "row", alignItems: "center", gap: 10 };
const input = {
  backgroundColor: "white",
  borderWidth: 1,
  borderColor: "#dce5df",
  borderRadius: 14,
  padding: 15,
  fontSize: 16,
  color: "#172f2a",
};
function Action({
  icon: Icon,
  children,
  onPress,
  variant = "default",
  disabled,
}) {
  return (
    <Button
      {...{ onPress, variant, disabled }}
      className="rounded-2xl h-14 flex-1"
    >
      {Icon && (
        <Icon size={18} color={variant === "outline" ? green : "white"} />
      )}
      <Text style={{ fontSize: 15, fontWeight: "600" }}>{children}</Text>
    </Button>
  );
}
function Note({ children }) {
  return <Text style={{ color: muted, lineHeight: 21 }}>{children}</Text>;
}
function Sample({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  return (
    <View style={row}>
      <Action
        variant="outline"
        onPress={() => (status.playing ? player.pause() : player.play())}
      >
        {status.playing ? "Jeda" : "Putar sampel"}
      </Action>
    </View>
  );
}
function Player({ source }) {
  const player = useAudioPlayer(null),
    status = useAudioPlayerStatus(player);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true,
      url;
    audio
      .load(source)
      .then((uri) => {
        if (!active) return audio.release(uri);
        url = uri;
        player.replace(uri);
      })
      .catch(() => fail(true));
    return () => {
      active = false;
      if (url) audio.release(url);
    };
  }, [source]);
  return error ? (
    <Note>Audio tidak tersedia</Note>
  ) : (
    <View style={row}>
      <Action
        icon={status.playing ? Pause : Play}
        onPress={() => (status.playing ? player.pause() : player.play())}
      >
        {status.playing ? "Jeda" : "Putar audio"}
      </Action>
    </View>
  );
}
function download(content, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(content);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function Studio() {
  const [tab, nav] = useState(0),
    [title, name] = useState(""),
    [items, list] = useState([]),
    [q, search] = useState(""),
    [detail, open] = useState(null),
    [confirm, ask] = useState(false);
  const [prefs, configure] = useState({ lang: "id-ID", sound: false }),
    [ready, init] = useState(false),
    [msg, notice] = useState(""),
    [phase, setPhase] = useState("idle"),
    [seconds, tick] = useState(0),
    [lines, show] = useState([]),
    [draft, preview] = useState("");
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const current = useRef(null),
    state = useRef("idle"),
    busy = useRef(false),
    timer = useRef(),
    history = useRef([]),
    writes = useRef(Promise.resolve());
  const active = phase !== "idle",
    running = phase === "live",
    paused = phase === "paused";
  function change(p) {
    state.current = p;
    setPhase(p);
  }
  function persist(data) {
    history.current = data;
    list(data);
    writes.current = writes.current
      .then(() => Storage.setItem("meetings", JSON.stringify(data)))
      .catch(() =>
        notice("Gagal menyimpan riwayat. Salin transkrip sebelum keluar."),
      );
  }
  function checkpoint(done = false) {
    const m = current.current;
    if (m)
      persist([
        { ...m, unfinished: !done },
        ...history.current.filter((i) => i.id !== m.id),
      ]);
  }
  useEffect(() => {
    Promise.all(["meetings", "prefs"].map((k) => Storage.getItem(k)))
      .then(([a, b]) => {
        history.current = JSON.parse(a || "[]");
        list(history.current);
        if (b) configure(JSON.parse(b));
        init(true);
      })
      .catch(() => notice("Riwayat tidak dapat dibaca."));
  }, []);
  function option(p) {
    const next = { ...prefs, ...p };
    configure(next);
    Storage.setItem("prefs", JSON.stringify(next)).catch(() =>
      notice("Pengaturan gagal disimpan"),
    );
  }
  function elapsed() {
    const m = current.current;
    return m
      ? Math.floor((m.total + (m.start ? Date.now() - m.start : 0)) / 1000)
      : 0;
  }
  useEffect(() => {
    if (running) {
      const t = setInterval(() => tick(elapsed()), 250);
      return () => clearInterval(t);
    }
  }, [running]);
  function freeze() {
    const m = current.current;
    if (m?.start) {
      m.total += Date.now() - m.start;
      m.start = 0;
      m.duration = elapsed();
      tick(m.duration);
    }
  }
  function finish() {
    clearTimeout(timer.current);
    freeze();
    checkpoint(true);
    open(current.current);
    current.current = null;
    change("idle");
    nav(1);
    name("");
    preview("");
    show([]);
    tick(0);
  }
  listen("result", (e) => {
    const m = current.current;
    if (!m || prefs.sound) return;
    const text = e.results[0]?.transcript?.trim();
    if (!text) return;
    if (!e.isFinal) return preview(text);
    preview("");
    m.duration = elapsed();
    m.lines = [...m.lines, { t: m.duration, text }];
    show(m.lines);
    checkpoint();
  });
  listen("error", (e) => {
    if (current.current && !prefs.sound && state.current === "live") {
      notice(
        "Transkripsi terhenti • " +
          e.error +
          ". Coba lanjutkan atau gunakan mode audio.",
      );
      freeze();
      change("paused");
    }
  });
  listen("end", () => {
    clearTimeout(timer.current);
    if (!current.current || prefs.sound) return;
    if (state.current === "ending") return finish();
    freeze();
    change("paused");
    checkpoint();
  });
  async function start() {
    if (busy.current) return;
    clearTimeout(timer.current);
    busy.current = true;
    notice("");
    try {
      if (!prefs.sound && !speech.isRecognitionAvailable())
        throw Error(
          "Pengenalan suara tidak tersedia. Pilih mode audio di Pengaturan.",
        );
      if (
        !(
          await (prefs.sound
            ? requestRecordingPermissionsAsync()
            : speech.requestPermissionsAsync())
        ).granted
      )
        throw Error("Izinkan akses mikrofon untuk merekam.");
      if (prefs.sound && !paused) {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
      }
      const id = String(Date.now());
      current.current ??= {
        id,
        title: title.trim() || "Rapat " + date(id),
        lines: [],
        duration: 0,
        total: 0,
        lang: prefs.lang,
      };
      current.current.start = Date.now();
      change("live");
      if (prefs.sound) await recorder.record();
      else
        speech.start({
          lang: prefs.lang,
          continuous: true,
          interimResults: true,
        });
    } catch (e) {
      notice(e.message);
      freeze();
      change(paused ? "paused" : "idle");
      if (!paused) current.current = null;
    } finally {
      busy.current = false;
    }
  }
  async function stop(pause) {
    if (busy.current) return;
    busy.current = true;
    freeze();
    try {
      if (prefs.sound) {
        if (pause) {
          await recorder.pause();
          change("paused");
          return;
        }
        change("ending");
        await recorder.stop();
        current.current.source = await audio.save(
          recorder.uri,
          current.current.id,
        );
        finish();
      } else if (paused) finish();
      else {
        change(pause ? "pausing" : "ending");
        timer.current = setTimeout(() => {
          if (state.current === "ending") finish();
          else if (state.current === "pausing") change("paused");
        }, 3000);
        speech.stop();
      }
    } catch (e) {
      notice(e.message);
      change("paused");
    } finally {
      busy.current = false;
    }
  }
  const [testClip, clip] = useState(null);
  const testing = phase === "testing";
  async function testMic() {
    if (busy.current) return;
    busy.current = true;
    notice("");
    try {
      if (state.current === "testing") {
        await recorder.stop();
        clip(recorder.uri);
        change("idle");
        tick(0);
      } else {
        if (state.current !== "idle") return;
        if (!(await requestRecordingPermissionsAsync()).granted)
          throw Error("Izinkan akses mikrofon di pengaturan perangkat.");
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        if (testClip) {
          await audio.discard(testClip);
          clip(null);
        }
        await recorder.prepareToRecordAsync();
        await recorder.record();
        change("testing");
      }
    } catch (e) {
      notice(e.message);
      change("idle");
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!testing) return;
    const start = Date.now();
    const t = setInterval(() => {
      const n = Math.floor((Date.now() - start) / 1000);
      tick(n);
      if (n >= 10) testMic();
    }, 250);
    return () => clearInterval(t);
  }, [testing]);
  function go(i) {
    if (testing || busy.current) return;
    if (testClip) {
      audio.discard(testClip).catch(() => {});
      clip(null);
    }
    if (current.current && i === 1) {
      notice("Selesaikan rapat untuk membuka riwayat.");
      return;
    }
    nav(i);
    open(null);
    ask(false);
    notice("");
  }
  const transcript = detail?.lines
    .map((l) => time(l.t) + "  " + l.text)
    .join("\n");
  return (
    <SafeAreaView
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 560,
        alignSelf: "center",
        backgroundColor: "#f5f8f5",
      }}
    >
      <View style={{ ...row, padding: 20 }}>
        <Image
          source={require("./icon.png")}
          style={{ width: 34, height: 34, borderRadius: 10 }}
        />
        <Text style={{ fontWeight: "800", fontSize: 23, flex: 1 }}>Titen</Text>
        <Text style={{ color: green, fontWeight: "600" }}>
          {running ? "● Merekam" : paused ? "Ⅱ Dijeda" : "Perangkat ini"}
        </Text>
      </View>
      <ScrollView
        key={tab + String(!!detail)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          gap: 16,
          paddingBottom: 32,
        }}
      >
        {detail && (
          <Pressable style={row} onPress={() => go(1)}>
            <ArrowLeft size={18} color={green} />
            <Text>Riwayat</Text>
          </Pressable>
        )}
        <Text style={{ fontSize: 29, fontWeight: "700", letterSpacing: -1 }}>
          {detail?.title || ["Studio rapat", "Riwayat", "Pengaturan"][tab]}
        </Text>
        {!!msg && (
          <Text
            style={{
              color: "#95451c",
              backgroundColor: "#fff0db",
              padding: 12,
              borderRadius: 12,
            }}
          >
            {msg}
          </Text>
        )}
        {tab === 0 ? (
          <>
            <TextInput
              style={input}
              placeholder="Judul rapat"
              value={title}
              editable={!active}
              onChangeText={name}
            />
            <View
              style={{
                ...card,
                backgroundColor: "#073e36",
                alignItems: "center",
                paddingVertical: 26,
              }}
            >
              <Text style={{ color: "#b2e7ce" }}>
                Mikrofon ·{" "}
                {prefs.sound
                  ? "Audio lokal"
                  : prefs.lang === "id-ID"
                    ? "Bahasa Indonesia"
                    : "English"}
              </Text>
              <Text
                style={{
                  fontSize: 46,
                  lineHeight: 58,
                  fontWeight: "600",
                  fontVariant: ["tabular-nums"],
                  color: "white",
                }}
              >
                {time(seconds)}
              </Text>
              <View style={{ ...row, gap: 4, height: 52 }}>
                {Array.from({ length: 35 }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      width: 4,
                      borderRadius: 4,
                      height:
                        5 +
                        Math.abs(
                          Math.sin(i * 1.7 + (running ? seconds : 0)) *
                            Math.cos(i * 0.25),
                        ) *
                          (running ? 43 : 17),
                      backgroundColor: running ? "#80f4c6" : "#559284",
                    }}
                  />
                ))}
              </View>
              <Text style={{ color: "white" }}>
                {running
                  ? "Merekam"
                  : paused
                    ? "Dijeda"
                    : active
                      ? "Menyelesaikan…"
                      : "Siap merekam"}
              </Text>
            </View>
            <View style={row}>
              {!active ? (
                <Action disabled={!ready} icon={Mic} onPress={start}>
                  Mulai merekam
                </Action>
              ) : (
                <>
                  <Action
                    disabled={!running && !paused}
                    variant="outline"
                    icon={paused ? Play : Pause}
                    onPress={paused ? start : () => stop(true)}
                  >
                    {paused ? "Lanjutkan" : "Jeda"}
                  </Action>
                  <Action
                    disabled={!running && !paused}
                    variant="destructive"
                    icon={Square}
                    onPress={() => stop(false)}
                  >
                    Selesai
                  </Action>
                </>
              )}
            </View>
            <View style={card}>
              <View style={row}>
                <AudioLines color={green} size={20} />
                <Text className="font-semibold text-lg">
                  {prefs.sound ? "Audio lokal" : "Transkrip langsung"}
                </Text>
              </View>
              {prefs.sound ? (
                <Note>
                  Audio disimpan di perangkat setelah rapat selesai. Biarkan
                  aplikasi tetap terbuka.
                </Note>
              ) : (
                <>
                  {!lines.length && !draft && (
                    <Note>
                      {active
                        ? "Menunggu ucapan…"
                        : "Layanan pengenalan suara perangkat atau browser dapat memproses audio secara daring. Hanya teks final yang disimpan di sini."}
                    </Note>
                  )}
                  <Note>{draft}</Note>
                  <Lines data={[...lines].reverse()} />
                </>
              )}
            </View>
          </>
        ) : tab === 2 ? (
          <>
            <View style={card}>
              <Text className="font-semibold text-lg">Bahasa transkripsi</Text>
              <View style={row}>
                {["id-ID", "en-US"].map((lang, i) => (
                  <Action
                    key={lang}
                    disabled={active || prefs.sound}
                    variant={lang === prefs.lang ? "default" : "outline"}
                    onPress={() => option({ lang })}
                  >
                    {i ? "English" : "Indonesia"}
                  </Action>
                ))}
              </View>
              <View style={row}>
                <Text style={{ flex: 1 }}>Rekam audio saja</Text>
                <Switch
                  disabled={active}
                  value={prefs.sound}
                  onValueChange={(sound) => option({ sound })}
                />
              </View>
              <Note>
                Mode audio menyimpan rekaman tanpa transkripsi. Pengaturan
                dikunci selama rapat.
              </Note>
            </View>
            <View style={card}>
              <Text className="font-semibold text-lg">Mikrofon</Text>
              <Note>
                Rekam sampel 10 detik lalu dengarkan hasilnya. Sampel dihapus
                saat berpindah tab.
              </Note>
              <View style={row}>
                <Action
                  disabled={active && !testing}
                  icon={testing ? Square : Mic}
                  onPress={testMic}
                >
                  {testing ? "Hentikan tes · " + time(seconds) : "Tes mikrofon"}
                </Action>
              </View>
              {testClip && <Sample uri={testClip} />}
            </View>
            <View style={card}>
              <Text className="font-semibold text-lg">Akun Titen</Text>
              <Note>Riwayat lokal tidak disinkronkan dengan akun.</Note>
              <View style={row}>
                <Action
                  variant="outline"
                  onPress={() => Linking.openURL("https://titen.nggalek.co")}
                >
                  Titen Web
                </Action>
                <Action
                  variant="outline"
                  onPress={() =>
                    Linking.openURL("https://titen.nggalek.co/studio/billing")
                  }
                >
                  Tagihan
                </Action>
              </View>
            </View>
          </>
        ) : detail ? (
          <>
            <Note>
              {date(detail.id)} · {time(detail.duration)}
            </Note>
            {detail.source ? (
              <>
                <Player source={detail.source} />
                {Platform.OS === "web" && (
                  <View style={row}>
                    <Action
                      variant="outline"
                      onPress={async () => {
                        try {
                          const url = await audio.load(detail.source);
                          const blob = await (await fetch(url)).blob();
                          audio.release(url);
                          download(
                            blob,
                            detail.title +
                              (blob.type.includes("mp4") ? ".m4a" : ".webm"),
                          );
                        } catch {
                          notice("Audio tidak tersedia");
                        }
                      }}
                    >
                      Unduh audio
                    </Action>
                  </View>
                )}
              </>
            ) : (
              <View style={card}>
                {transcript ? (
                  <>
                    <View style={row}>
                      <Action
                        icon={Copy}
                        onPress={async () => {
                          try {
                            await setStringAsync(transcript);
                            notice("Transkrip disalin");
                          } catch {
                            notice("Gagal menyalin");
                          }
                        }}
                      >
                        Salin
                      </Action>
                      {(Platform.OS !== "web" || navigator.share) && (
                        <Action
                          variant="outline"
                          icon={Share2}
                          onPress={() =>
                            Platform.OS === "web"
                              ? navigator
                                  .share({ text: transcript })
                                  .catch(() => {})
                              : Share.share({ message: transcript })
                          }
                        >
                          Bagikan
                        </Action>
                      )}
                    </View>
                    {Platform.OS === "web" && (
                      <View style={row}>
                        <Action
                          variant="outline"
                          onPress={() =>
                            download(
                              new Blob([transcript], {
                                type: "text/plain;charset=utf-8",
                              }),
                              detail.title + ".txt",
                            )
                          }
                        >
                          Unduh TXT
                        </Action>
                      </View>
                    )}
                    <Lines data={detail.lines} />
                  </>
                ) : (
                  <Note>Tidak ada ucapan final.</Note>
                )}
              </View>
            )}
            <View style={row}>
              {confirm && (
                <Action variant="outline" onPress={() => ask(false)}>
                  Batal
                </Action>
              )}
              <Action
                variant="destructive"
                icon={Trash2}
                onPress={async () => {
                  if (!confirm) return ask(true);
                  try {
                    if (detail.source) await audio.remove(detail.source);
                    persist(items.filter((i) => i.id !== detail.id));
                    go(1);
                  } catch {
                    notice("Gagal menghapus audio");
                  }
                }}
              >
                {confirm ? "Ya, hapus" : "Hapus rapat"}
              </Action>
            </View>
          </>
        ) : (
          <>
            <TextInput
              style={input}
              placeholder="Cari rapat dan transkrip"
              value={q}
              onChangeText={search}
            />
            {!items.some(matches) && (
              <Note>
                {q ? "Tidak ada hasil." : "Belum ada rapat tersimpan."}
              </Note>
            )}
            {items.filter(matches).map((m) => (
              <Pressable
                key={m.id}
                style={{ ...card, ...row }}
                onPress={() => open(m)}
              >
                <View style={{ flex: 1, gap: 6 }}>
                  <Text className="font-semibold text-lg">{m.title}</Text>
                  <Note>
                    {date(m.id)} · {time(m.duration)}
                  </Note>
                  <Note>
                    {m.unfinished
                      ? "Tidak lengkap"
                      : m.source
                        ? "Audio"
                        : m.lines.length + " segmen"}
                  </Note>
                </View>
                <ChevronRight color={green} />
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
      <View
        style={{
          ...row,
          backgroundColor: "white",
          borderTopColor: "#e2ebe6",
          borderTopWidth: 1,
          paddingVertical: 14,
        }}
      >
        {[Mic, History, Settings2].map((Icon, i) => (
          <Pressable
            key={i}
            onPress={() => go(i)}
            style={{ flex: 1, alignItems: "center", gap: 4 }}
          >
            <Icon size={22} color={tab === i ? green : muted} />
            <Text
              style={{
                color: tab === i ? green : muted,
                fontWeight: tab === i ? "700" : "400",
              }}
            >
              {tabs[i]}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
  function matches(m) {
    return (
      m.id !== current.current?.id &&
      [m.title, ...m.lines.map((l) => l.text)]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase())
    );
  }
}
function Lines({ data }) {
  return data.map((l, i) => (
    <View key={i}>
      <Note>{time(l.t)}</Note>
      <Text style={{ fontSize: 17, lineHeight: 25 }}>{l.text}</Text>
    </View>
  ));
}
registerRootComponent(() => (
  <SafeAreaProvider>
    <StatusBar barStyle="dark-content" />
    <Studio />
  </SafeAreaProvider>
));
