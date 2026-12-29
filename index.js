import { useAccount } from "./account";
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
  Search,
  X,
  Download,
  Globe,
  CreditCard,
  FileAudio,
  FileText,
  PenLine,
} from "lucide-react-native";
import { Button } from "./ui/button";
import { Text } from "./ui/text";
import Storage from "@react-native-async-storage/async-storage";
import { api } from "./account";
import { useCapture, storePart, removePart, partURL } from "./capture";
import { Live } from "./live.mjs";
import { MinuteWriter } from "./pcm.mjs";
import { sync, fingerprint } from "./sync";
import { saveHistory, loadHistory } from "./history";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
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

const theme = {
  bg: "transparent",
  surface: "rgba(255, 255, 255, 0.62)",
  surfaceSolid: "#FFFFFF",
  surfaceTint: "rgba(255, 255, 255, 0.42)",
  ink: "#16181D",
  muted: "#636874",
  tertiary: "#8E939E",
  accent: "#0071E3",
  accentSoft: "rgba(0, 113, 227, 0.11)",
  live: "#FF3B30",
  liveSoft: "rgba(255, 59, 48, 0.12)",
  amber: "#B25000",
  amberSoft: "rgba(255, 149, 0, 0.14)",
  hairline: "rgba(255, 255, 255, 0.78)",
  divider: "rgba(60, 60, 67, 0.08)",
  borderStrong: "rgba(60, 60, 67, 0.12)",
  stage: "#0F172A",
};

const glassSurface = Platform.select({
  web: {
    backdropFilter: "blur(24px) saturate(180%)",
    WebkitBackdropFilter: "blur(24px) saturate(180%)",
    backgroundImage:
      "linear-gradient(145deg, rgba(255, 255, 255, 0.76) 0%, rgba(255, 255, 255, 0.46) 100%)",
    boxShadow:
      "inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 0 0 0.5px rgba(15, 23, 42, 0.05)",
  },
  default: {
    backgroundColor: "rgba(255, 255, 255, 0.82)",
  },
});

const cardShadow = glassSurface;

const stageShadow = Platform.select({
  web: {
    backgroundImage:
      "radial-gradient(120% 85% at 50% -10%, rgba(64, 156, 255, 0.34) 0%, rgba(16, 24, 40, 0) 58%), radial-gradient(80% 70% at 88% 108%, rgba(94, 92, 230, 0.24) 0%, rgba(10, 14, 23, 0) 65%), linear-gradient(165deg, #162238 0%, #0E1525 52%, #0B101B 100%)",
    boxShadow:
      "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(255, 255, 255, 0.05), 0 8px 24px -16px rgba(15, 23, 42, 0.28)",
  },
  default: {},
});

const pillShadow = Platform.select({
  web: {
    backgroundImage:
      "linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.78) 100%)",
    boxShadow:
      "inset 0 1px 0 rgba(255, 255, 255, 1), 0 0 0 0.5px rgba(15, 23, 42, 0.06)",
  },
  default: {},
});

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
  backgroundColor: theme.surface,
  borderRadius: 24,
  padding: 20,
  gap: 14,
  borderWidth: 1,
  borderColor: theme.hairline,
  ...cardShadow,
};

const groupCard = {
  backgroundColor: theme.surface,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: theme.hairline,
  overflow: "hidden",
  ...cardShadow,
};

const row = { flexDirection: "row", alignItems: "center", gap: 10 };

const inputWrap = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  backgroundColor: theme.surface,
  borderWidth: 1,
  borderColor: theme.hairline,
  borderRadius: 18,
  paddingHorizontal: 16,
  height: 52,
  ...cardShadow,
};

const inputField = {
  flex: 1,
  fontSize: 16,
  color: theme.ink,
  height: "100%",
  letterSpacing: -0.2,
};

function SectionLabel({ children }) {
  return (
    <Text
      style={{
        fontSize: 12,
        fontWeight: "600",
        color: theme.muted,
        letterSpacing: 0.7,
        textTransform: "uppercase",
        marginLeft: 14,
        marginBottom: -10,
        marginTop: 4,
      }}
    >
      {children}
    </Text>
  );
}

function IconWell({
  icon: Icon,
  color = theme.accent,
  bg = theme.accentSoft,
  size = 34,
  iconSize = 17,
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon size={iconSize} color={color} strokeWidth={2} />
    </View>
  );
}

function Action({
  icon: Icon,
  children,
  onPress,
  variant = "default",
  disabled,
  style,
}) {
  const isLight =
    variant === "outline" || variant === "secondary" || variant === "ghost";
  const iconColor = isLight ? theme.ink : "#FFFFFF";
  const textColor = isLight ? theme.ink : "#FFFFFF";
  return (
    <Button
      {...{ onPress, variant, disabled }}
      style={[
        {
          flex: 1,
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 9,
          paddingHorizontal: 12,
          paddingVertical: 12,
          borderRadius: 28,
          opacity: disabled ? 0.5 : 1,
        },
        variant === "default" && {
          backgroundColor: theme.accent,
          ...(Platform.OS === "web"
            ? {
                backgroundImage:
                  "linear-gradient(180deg, #1E90FF 0%, #0071E3 100%)",
                boxShadow:
                  "inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 4px 12px -6px rgba(0, 113, 227, 0.38)",
              }
            : {}),
        },
        variant === "destructive" && {
          backgroundColor: theme.live,
          ...(Platform.OS === "web"
            ? {
                backgroundImage:
                  "linear-gradient(180deg, #FF554A 0%, #FF3B30 100%)",
                boxShadow:
                  "inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 4px 12px -6px rgba(255, 59, 48, 0.34)",
              }
            : {}),
        },
        variant === "outline" && {
          backgroundColor: "rgba(255, 255, 255, 0.64)",
          borderColor: theme.hairline,
          borderWidth: 1,
          ...glassSurface,
        },
        style,
      ]}
    >
      {Icon && <Icon size={20} color={iconColor} strokeWidth={2.2} />}
      <Text
        style={{
          fontSize: 16,
          lineHeight: 22,
          textAlign: "center",
          flexShrink: 1,
          fontWeight: "600",
          letterSpacing: -0.2,
          color: textColor,
        }}
      >
        {children}
      </Text>
    </Button>
  );
}

function Note({ children, style }) {
  return (
    <Text
      style={[
        {
          color: theme.muted,
          fontSize: 14,
          lineHeight: 20,
          letterSpacing: -0.1,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

function Sample({ uri }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  return (
    <View style={row}>
      <Action
        variant="outline"
        icon={status.playing ? Pause : Play}
        onPress={() => (status.playing ? player.pause() : player.play())}
      >
        {status.playing ? "Jeda" : "Putar sampel"}
      </Action>
    </View>
  );
}

function Parts({ parts }) {
  const [i, select] = useState(0);
  return (
    <View style={card}>
      <View style={row}>
        <Action variant="outline" disabled={!i} onPress={() => select(i - 1)}>
          Sebelumnya
        </Action>
        <Note>
          {i + 1} / {parts.length}
        </Note>
        <Action
          variant="outline"
          disabled={i >= parts.length - 1}
          onPress={() => select(i + 1)}
        >
          Berikutnya
        </Action>
      </View>
      <Player key={parts[i].key} source={parts[i].key} part />
      {Platform.OS === "web" && (
        <View style={row}>
          <Action
            variant="outline"
            onPress={async () => {
              const url = await partURL(parts[i].key);
              try {
                download(
                  await (await fetch(url)).blob(),
                  parts[i].key + ".wav",
                );
              } finally {
                audio.release(url);
              }
            }}
          >
            Unduh bagian ini
          </Action>
        </View>
      )}
    </View>
  );
}
function Player({ source, part }) {
  const player = useAudioPlayer(null),
    status = useAudioPlayerStatus(player);
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true,
      url;
    (part ? partURL(source) : audio.load(source))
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
    <View style={card}>
      <Note>Audio tidak tersedia</Note>
    </View>
  ) : (
    <View style={{ ...card, padding: 14 }}>
      <View style={row}>
        <Action
          icon={status.playing ? Pause : Play}
          onPress={() => (status.playing ? player.pause() : player.play())}
        >
          {status.playing ? "Jeda" : "Putar audio"}
        </Action>
      </View>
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

function App() {
  const account = useAccount();
  if (account.signed && account.token) return <Studio account={account} />;
  const pending = !!account.code;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F5F9FF" }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 28,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 380,
            alignSelf: "center",
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 25,
              overflow: "hidden",
              backgroundColor: "white",
            }}
          >
            <Image
              source={require("./icon.png")}
              style={{ width: 88, height: 88, transform: [{ scale: 1.24 }] }}
            />
          </View>
          <Text
            style={{
              fontSize: 32,
              lineHeight: 40,
              fontWeight: "700",
              letterSpacing: -1,
              color: theme.ink,
              marginTop: 22,
              textAlign: "center",
            }}
          >
            {pending ? "Konfirmasi di browser" : "Masuk ke Titen"}
          </Text>
          <Text
            style={{
              fontSize: 16,
              lineHeight: 24,
              color: "#495973",
              marginTop: 10,
              marginBottom: 26,
              textAlign: "center",
              maxWidth: 310,
            }}
          >
            {pending
              ? "Cocokkan kode ini, setujui akses, lalu kembali ke Titen."
              : "Masuk dengan akun Titen untuk merekam rapat dan membaca transkrip."}
          </Text>
          {!!account.warning && (
            <Text
              style={{
                textAlign: "center",
                color: "#AC361F",
                marginBottom: 18,
              }}
            >
              {account.warning}
            </Text>
          )}
          {pending && (
            <Text
              selectable
              style={{
                fontSize: 24,
                lineHeight: 34,
                letterSpacing: 3,
                fontWeight: "700",
                marginBottom: 24,
                color: theme.ink,
              }}
            >
              {account.code}
            </Text>
          )}
          {pending || !account.waiting ? (
            <View style={{ ...row, width: "100%" }}>
              <Action
                icon={Globe}
                onPress={
                  pending
                    ? () => Linking.openURL(account.verifyUrl)
                    : account.login
                }
              >
                {pending ? "Buka kembali browser" : "Masuk lewat browser"}
              </Action>
            </View>
          ) : (
            <Note>{account.label}</Note>
          )}
          {pending && (
            <Pressable
              accessibilityRole="button"
              onPress={account.cancel}
              style={{ padding: 16 }}
            >
              <Text style={{ fontWeight: "600", color: theme.accent }}>
                Batal
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
function Studio({ account }) {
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
    history = useRef([]),
    writes = useRef(Promise.resolve()),
    dirty = useRef(false);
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
    if (dirty.current) return;
    dirty.current = true;
    writes.current = writes.current
      .then(() => {
        dirty.current = false;
        return saveHistory(history.current);
      })
      .catch(() =>
        notice("Gagal menyimpan riwayat. Salin transkrip sebelum keluar."),
      );
  }
  function checkpoint(done = false) {
    const m = current.current;
    if (m)
      persist([
        {
          ...m,
          confirmed: live.current?.confirmed ?? m.confirmed,
          unfinished: !done || !!m.lost,
        },
        ...history.current.filter((i) => i.id !== m.id),
      ]);
  }
  useEffect(() => {
    Promise.all([loadHistory(), Storage.getItem("prefs")])
      .then(([a, b]) => {
        history.current = a;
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
  const live = useRef(null),
    writer = useRef(null),
    saving = useRef(Promise.resolve()),
    syncing = useRef(new Set());
  const capture = useCapture((data, rate, channels) => {
    if (state.current === "live") writer.current?.push(data, rate, channels);
  });
  async function synchronize(m, token) {
    if (!token || !m.owner || syncing.current.has(m.id)) return;
    syncing.current.add(m.id);
    try {
      await sync(m, token, () => {
        if (current.current === m) {
          show([...m.lines]);
          checkpoint();
        } else if (history.current.some((x) => x.id === m.id)) {
          persist(history.current.map((x) => (x.id === m.id ? { ...m } : x)));
          open((d) => (d?.id === m.id ? { ...m } : d));
        }
      });
    } catch (e) {
      if (current.current === m)
        notice(
          e.status === 403
            ? "Periksa akun dan koneksi Google Drive. Audio tetap disimpan."
            : "Sinkronisasi tertunda. Rekaman tetap berjalan.",
        );
    } finally {
      syncing.current.delete(m.id);
    }
  }
  useEffect(() => {
    if (!ready || !account.token) return;
    const token = account.token;
    function run() {
      const m = current.current;
      if (m?.owner && (m.outbox.length || m.ending.length || m.from != null))
        synchronize(m, token);
      for (const item of history.current) {
        if (item.id === m?.id || !item.pending) continue;
        if (!item.stopped) {
          item.stopped = true;
          item.from ??= item.confirmed || 0;
          for (const id of item.sessions || [])
            if (!item.ending.includes(id)) item.ending.push(id);
        }
        synchronize(item, token);
      }
    }
    run();
    const interval = setInterval(run, 10000);
    return () => clearInterval(interval);
  }, [ready, account.token]);
  function setup(m, token) {
    const savePart = (data, startMs, durationMs) => {
      const key = m.id + "-" + startMs;
      saving.current = saving.current
        .then(async () => {
          await storePart(key, data);
          m.parts.push({ key, index: m.parts.length, startMs, durationMs });
          m.duration = Math.floor((startMs + durationMs) / 1000);
          checkpoint();
        })
        .catch(() => {
          m.lost = true;
          notice("Gagal menyimpan bagian audio. Periksa ruang penyimpanan.");
        });
    };
    writer.current = new MinuteWriter(savePart, (frame) =>
      live.current?.push(frame),
    );
    if (!m.owner) return;
    const session = (live.current = new Live({
      request: (path, body) => api(path, token, body),
      id: m.title.slice(0, 200),
      lang: m.lang.split("-")[0],
      socket: (url, key) =>
        Platform.OS === "web"
          ? new WebSocket(url, ["soniox-api-key", key])
          : new WebSocket(url, null, {
              headers: { Authorization: "Bearer " + key },
            }),
      status: notice,
      preview,
      onMeeting: (id, sid) => {
        m.cloud = id;
        m.sessions.push(sid);
        checkpoint();
      },
      final: (segment, sessionId) => {
        m.outbox.push({ ...segment, sessionId });
        m.lines.push({ ...segment, t: Math.floor(segment.startMs / 1000) });
        show([...m.lines]);
        checkpoint();
      },
      pendingEnd: (id) => {
        m.ending.push(id);
        m.sessions = m.sessions.filter((x) => x !== id);
        if (current.current === m) checkpoint();
      },
      onBatch: (at, e) => {
        m.from = at;
        preview("");
        if ([401, 402, 403].includes(e?.status)) {
          notice(
            "Akses transkripsi ditolak. Audio tetap disimpan di perangkat.",
          );
          m.blocked = true;
        } else
          notice(
            "Mode pemulihan · audio disimpan dan dikirim per menit saat terhubung.",
          );
        checkpoint();
      },
    }));
    return session.begin();
  }
  async function start() {
    if (
      busy.current ||
      !ready ||
      !account.token ||
      !account.canRecord ||
      account.waiting ||
      (!paused && active)
    )
      return;
    busy.current = true;
    notice("");
    change("starting");
    try {
      if (!(await requestRecordingPermissionsAsync()).granted)
        throw Error("Izinkan akses mikrofon untuk merekam.");
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      const id = String(Date.now());
      const owner = prefs.sound ? null : await fingerprint(account.token);
      await capture.start();
      if (!paused) {
        const m = (current.current = {
          id,
          title: title.trim() || "Rapat " + date(id),
          lines: [],
          duration: 0,
          total: 0,
          lang: prefs.lang,
          parts: [],
          owner,
          pending: !!owner,
          outbox: [],
          ending: [],
          sessions: [],
        });
        await setup(m, account.token);
      }
      current.current.start = Date.now();
      change("live");
      checkpoint();
      activateKeepAwakeAsync("titen").catch(() => {});
    } catch (e) {
      try {
        capture.stop();
      } catch {}
      notice(e.message);
      change(paused ? "paused" : "idle");
      if (!paused) {
        current.current = null;
        writer.current = null;
        live.current = null;
        if ([401, 402, 403].includes(e.status)) account.refresh();
      }
    } finally {
      busy.current = false;
    }
  }
  async function stop(pause) {
    if (busy.current || !current.current) return;
    busy.current = true;
    freeze();
    const m = current.current;
    try {
      change(pause ? "pausing" : "ending");
      if (!paused) capture.stop();
      writer.current.flush();
      await saving.current;
      if (pause) {
        change("paused");
        checkpoint();
        return;
      }
      await live.current?.close();
      m.stopped = true;
      m.unfinished = !!m.lost;
      m.confirmed = live.current?.confirmed;
      live.current = null;
      writer.current = null;
      finish();
      if (m.owner) {
        synchronize(m, account.token);
        account.refresh();
      }
    } catch (e) {
      notice(e.message);
      change("paused");
    } finally {
      busy.current = false;
      deactivateKeepAwake("titen").catch(() => {});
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

  const filteredItems = items.filter(matches);

  return (
    <SafeAreaView
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        backgroundColor: "transparent",
      }}
    >
      {/* Top Brand Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingTop: 14,
          paddingBottom: 10,
          gap: 12,
        }}
      >
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "rgba(0,0,0,0.06)",
            ...pillShadow,
          }}
        >
          <Image
            source={require("./icon.png")}
            style={{
              width: "100%",
              height: "100%",
              transform: [{ scale: 1.24 }],
            }}
          />
        </View>
        <Text
          style={{
            fontWeight: "700",
            fontSize: 20,
            letterSpacing: -0.5,
            color: theme.ink,
            flex: 1,
          }}
        >
          Titen
        </Text>
        <Pressable
          disabled={active || account.waiting}
          onPress={account.refresh}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 11,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: running
              ? theme.liveSoft
              : paused
                ? theme.amberSoft
                : "rgba(255,255,255,0.88)",
            borderWidth: 1,
            borderColor: running
              ? "rgba(255,59,48,0.18)"
              : paused
                ? "rgba(255,149,0,0.22)"
                : theme.hairline,
          }}
        >
          {!running && !paused && account.canRecord && !account.offline && (
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 99,
                backgroundColor: "#34C759",
              }}
            />
          )}
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              letterSpacing: -0.1,
              color: running ? theme.live : paused ? theme.amber : theme.muted,
            }}
          >
            {running ? "● Merekam" : paused ? "Ⅱ Dijeda" : account.label}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        key={tab + String(!!detail)}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 6,
          gap: 18,
          paddingBottom: 28,
        }}
      >
        {detail && (
          <Pressable
            onPress={() => go(1)}
            style={{
              ...row,
              alignSelf: "flex-start",
              paddingVertical: 6,
              paddingLeft: 8,
              paddingRight: 14,
              borderRadius: 999,
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.hairline,
              gap: 6,
              ...pillShadow,
            }}
          >
            <ArrowLeft size={15} color={theme.accent} strokeWidth={2.4} />
            <Text
              style={{
                fontSize: 14,
                fontWeight: "600",
                color: theme.accent,
                letterSpacing: -0.1,
              }}
            >
              Riwayat
            </Text>
          </Pressable>
        )}

        <Text
          style={{
            fontSize: 32,
            lineHeight: 38,
            fontWeight: "700",
            letterSpacing: -1,
            color: theme.ink,
            marginBottom: -2,
          }}
        >
          {detail?.title || ["Studio rapat", "Riwayat", "Pengaturan"][tab]}
        </Text>

        {account.low && (
          <Pressable
            onPress={() =>
              Linking.openURL("https://titen.nggalek.co/studio/billing")
            }
          >
            <Text style={{ color: theme.accent }}>
              Saldo minimal 10 menit diperlukan. Buka tagihan
            </Text>
          </Pressable>
        )}
        {account.offline && (
          <Note>
            Server tidak tersedia. Rekaman tetap disimpan di perangkat.
          </Note>
        )}
        {!!msg && (
          <View
            style={{
              backgroundColor: "#FFF4E5",
              borderWidth: 1,
              borderColor: "rgba(255, 149, 0, 0.24)",
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderRadius: 16,
            }}
          >
            <Text
              style={{
                color: "#8A4300",
                fontSize: 13.5,
                fontWeight: "500",
                lineHeight: 19,
              }}
            >
              {msg}
            </Text>
          </View>
        )}

        {tab === 0 ? (
          <>
            {/* Meeting Title Input */}
            <View style={{ ...inputWrap, opacity: active ? 0.65 : 1 }}>
              <PenLine size={16} color={theme.tertiary} strokeWidth={2} />
              <TextInput
                style={inputField}
                placeholder="Judul rapat"
                placeholderTextColor={theme.tertiary}
                value={title}
                editable={!active}
                onChangeText={name}
              />
            </View>

            {/* Obsidian Studio Stage */}
            <View
              style={{
                backgroundColor: theme.stage,
                borderRadius: 30,
                paddingHorizontal: 22,
                paddingTop: 24,
                paddingBottom: 26,
                alignItems: "center",
                gap: 20,
                borderWidth: 1,
                borderColor: "rgba(255, 255, 255, 0.08)",
                ...stageShadow,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: "rgba(255, 255, 255, 0.08)",
                  paddingHorizontal: 13,
                  paddingVertical: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(255, 255, 255, 0.06)",
                }}
              >
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    backgroundColor: running
                      ? theme.live
                      : paused
                        ? "#FF9F0A"
                        : "#64D2FF",
                  }}
                />
                <Text
                  style={{
                    color: "rgba(255, 255, 255, 0.78)",
                    fontSize: 12.5,
                    fontWeight: "500",
                    letterSpacing: 0.1,
                  }}
                >
                  Mikrofon ·{" "}
                  {prefs.sound
                    ? "Audio lokal"
                    : prefs.lang === "id-ID"
                      ? "Bahasa Indonesia"
                      : "English"}
                </Text>
              </View>

              <Text
                style={{
                  fontSize: 54,
                  lineHeight: 62,
                  fontWeight: "300",
                  letterSpacing: -1.8,
                  fontVariant: ["tabular-nums"],
                  color: "#FFFFFF",
                }}
              >
                {time(seconds)}
              </Text>

              {/* Precision Audio Waveform */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3.5,
                  height: 54,
                }}
              >
                {Array.from({ length: 39 }, (_, i) => {
                  const center = 19;
                  const dist = Math.abs(i - center) / center;
                  const envelope = Math.max(0.18, 1 - Math.pow(dist, 1.65));
                  const wave = Math.abs(
                    Math.sin(i * 1.45 + (running ? seconds * 1.3 : 0.4)) *
                      Math.cos(i * 0.35),
                  );
                  const height =
                    4 + wave * envelope * (running ? 46 : paused ? 14 : 22);
                  return (
                    <View
                      key={i}
                      style={{
                        width: 2.5,
                        borderRadius: 99,
                        height,
                        backgroundColor: running
                          ? i % 2 === 0
                            ? "#FF453A"
                            : "#FF7B72"
                          : paused
                            ? "rgba(255, 255, 255, 0.25)"
                            : `rgba(100, 210, 255, ${0.32 + envelope * 0.45})`,
                      }}
                    />
                  );
                })}
              </View>

              <Text
                style={{
                  color: running
                    ? "#FF6961"
                    : paused
                      ? "#FFD60A"
                      : "rgba(255, 255, 255, 0.56)",
                  fontSize: 13,
                  fontWeight: "500",
                  letterSpacing: 0.2,
                }}
              >
                {running
                  ? "Merekam"
                  : paused
                    ? "Dijeda"
                    : active
                      ? phase === "starting"
                        ? "Memulai…"
                        : "Menyelesaikan…"
                      : account.waiting
                        ? "Memeriksa akun…"
                        : account.low
                          ? "Saldo tidak cukup"
                          : "Siap merekam"}
              </Text>
            </View>

            {/* Primary Controls */}
            <View style={{ ...row, gap: 12 }}>
              {!active ? (
                <Action
                  disabled={!ready || account.waiting || !account.canRecord}
                  icon={Mic}
                  onPress={start}
                >
                  Mulai merekam
                </Action>
              ) : (
                <>
                  <Action
                    disabled={
                      (!running && !paused) ||
                      (paused && (!account.canRecord || account.waiting))
                    }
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

            {/* Live Transcript Card */}
            <View style={card}>
              <View style={row}>
                <IconWell icon={AudioLines} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontWeight: "600",
                      fontSize: 16,
                      letterSpacing: -0.3,
                      color: theme.ink,
                    }}
                  >
                    {prefs.sound ? "Audio lokal" : "Transkrip langsung"}
                  </Text>
                </View>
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
                        : "Audio dikirim ke Soniox untuk transkripsi. Jika koneksi terputus, Titen mengunggah bagian audio yang tertunda saat kembali online."}
                    </Note>
                  )}
                  {!!draft && (
                    <Text
                      style={{
                        color: theme.accent,
                        fontSize: 15,
                        lineHeight: 22,
                        fontStyle: "italic",
                      }}
                    >
                      {draft}
                    </Text>
                  )}
                  {!!lines.length && (
                    <Lines data={lines.slice(-60).reverse()} />
                  )}
                </>
              )}
            </View>
          </>
        ) : tab === 2 ? (
          <>
            <SectionLabel>Transkripsi</SectionLabel>
            <View style={groupCard}>
              <View style={{ padding: 18, gap: 12 }}>
                <Text
                  style={{
                    fontWeight: "600",
                    fontSize: 16,
                    letterSpacing: -0.3,
                    color: theme.ink,
                  }}
                >
                  Bahasa transkripsi
                </Text>
                {/* Apple Segmented Control */}
                <View
                  style={{
                    flexDirection: "row",
                    backgroundColor: "#E9EEF5",
                    borderRadius: 14,
                    padding: 3,
                    gap: 3,
                  }}
                >
                  {["id-ID", "en-US"].map((lang, i) => {
                    const selected = lang === prefs.lang;
                    return (
                      <Pressable
                        key={lang}
                        disabled={active}
                        accessibilityRole="tab"
                        aria-selected={selected}
                        accessibilityState={{ selected, disabled: active }}
                        onPress={() => option({ lang })}
                        style={{
                          flex: 1,
                          height: 38,
                          borderRadius: 11,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: selected ? "#0067CF" : "transparent",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: selected ? "600" : "500",
                            letterSpacing: -0.1,
                            color: selected ? "#FFFFFF" : "#344054",
                          }}
                        >
                          {i ? "English" : "Indonesia"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                style={{
                  height: 1,
                  backgroundColor: theme.divider,
                  marginLeft: 18,
                }}
              />

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 18,
                  paddingVertical: 14,
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      fontSize: 15.5,
                      fontWeight: "500",
                      letterSpacing: -0.2,
                      color: theme.ink,
                    }}
                  >
                    Rekam audio saja
                  </Text>
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: theme.muted,
                      lineHeight: 17,
                    }}
                  >
                    Audio saja tidak dikirim ke server. Bahasa digunakan saat
                    transkripsi aktif.
                  </Text>
                </View>
                <Switch
                  disabled={active}
                  value={prefs.sound}
                  onValueChange={(sound) => option({ sound })}
                  trackColor={{ false: "#E5E5EA", true: "#34C759" }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>

            <SectionLabel>Perangkat</SectionLabel>
            <View style={card}>
              <View style={row}>
                <IconWell
                  icon={Mic}
                  color={testing ? theme.live : theme.accent}
                  bg={testing ? theme.liveSoft : theme.accentSoft}
                />
                <Text
                  style={{
                    fontWeight: "600",
                    fontSize: 16,
                    letterSpacing: -0.3,
                    color: theme.ink,
                  }}
                >
                  Mikrofon
                </Text>
              </View>
              <Note>
                Rekam sampel 10 detik lalu dengarkan hasilnya. Sampel dihapus
                saat berpindah tab.
              </Note>
              <View style={row}>
                <Action
                  disabled={active && !testing}
                  variant={testing ? "destructive" : "default"}
                  icon={testing ? Square : Mic}
                  onPress={testMic}
                >
                  {testing ? "Hentikan tes · " + time(seconds) : "Tes mikrofon"}
                </Action>
              </View>
              {testClip && <Sample uri={testClip} />}
            </View>

            <SectionLabel>Akun Titen</SectionLabel>
            <View style={row}>
              <Action
                disabled={active || account.waiting}
                onPress={account.refresh}
              >
                Perbarui saldo
              </Action>
              <Action
                disabled={active || account.waiting}
                variant="outline"
                onPress={account.logout}
              >
                Keluar
              </Action>
            </View>
            <View style={groupCard}>
              <Pressable
                onPress={() => Linking.openURL("https://titen.nggalek.co")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 18,
                  paddingVertical: 14,
                  gap: 12,
                }}
              >
                <IconWell icon={Globe} size={32} iconSize={16} />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 15.5,
                    fontWeight: "500",
                    color: theme.ink,
                    letterSpacing: -0.2,
                  }}
                >
                  Titen Web
                </Text>
                <ChevronRight size={17} color={theme.tertiary} />
              </Pressable>
              <View
                style={{
                  height: 1,
                  backgroundColor: theme.divider,
                  marginLeft: 62,
                }}
              />
              <Pressable
                onPress={() =>
                  Linking.openURL("https://titen.nggalek.co/studio/billing")
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 18,
                  paddingVertical: 14,
                  gap: 12,
                }}
              >
                <IconWell
                  icon={CreditCard}
                  color="#5856D6"
                  bg="rgba(88, 86, 214, 0.1)"
                  size={32}
                  iconSize={16}
                />
                <Text
                  style={{
                    flex: 1,
                    fontSize: 15.5,
                    fontWeight: "500",
                    color: theme.ink,
                    letterSpacing: -0.2,
                  }}
                >
                  Tagihan
                </Text>
                <ChevronRight size={17} color={theme.tertiary} />
              </Pressable>
            </View>
            <Note
              style={{
                textAlign: "center",
                fontSize: 12.5,
                paddingHorizontal: 12,
              }}
            >
              Rekaman audio saja tetap di perangkat. Transkripsi disinkronkan ke
              akun Titen.
            </Note>
          </>
        ) : detail ? (
          <>
            <View style={{ ...row, marginTop: -8, gap: 8 }}>
              <View
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.hairline,
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "500",
                    color: theme.muted,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {date(detail.id)} · {time(detail.duration)}
                </Text>
              </View>
            </View>

            {!!detail.parts?.length && <Parts parts={detail.parts} />}
            {detail.pending && (
              <Note>
                Transkripsi tertunda. Audio tersimpan di perangkat. Periksa
                koneksi, saldo dan Google Drive.
              </Note>
            )}
            {detail.source ? (
              <>
                <Player source={detail.source} />
                {Platform.OS === "web" && (
                  <View style={row}>
                    <Action
                      variant="outline"
                      icon={Download}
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
                    <View style={{ ...row, gap: 10 }}>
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
                          icon={Download}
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
                    <View
                      style={{
                        height: 1,
                        backgroundColor: theme.divider,
                        marginVertical: 2,
                      }}
                    />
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
                    for (const part of detail.parts || [])
                      await removePart(part.key);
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
            {/* Apple Spotlight-style Search Bar */}
            <View style={inputWrap}>
              <Search size={16} color={theme.tertiary} strokeWidth={2.2} />
              <TextInput
                style={inputField}
                placeholder="Cari rapat dan transkrip"
                placeholderTextColor={theme.tertiary}
                value={q}
                onChangeText={search}
              />
              {!!q && (
                <Pressable
                  onPress={() => search("")}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 99,
                    backgroundColor: "rgba(142,142,147,0.22)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={13} color={theme.muted} strokeWidth={2.5} />
                </Pressable>
              )}
            </View>

            {!filteredItems.length ? (
              <View
                style={{
                  ...card,
                  alignItems: "center",
                  paddingVertical: 44,
                  paddingHorizontal: 28,
                  gap: 12,
                }}
              >
                <IconWell
                  icon={History}
                  size={52}
                  iconSize={24}
                  color={theme.accent}
                  bg={theme.accentSoft}
                />
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: "600",
                    color: theme.ink,
                    letterSpacing: -0.3,
                    textAlign: "center",
                  }}
                >
                  {q ? "Tidak ada hasil." : "Belum ada rapat tersimpan."}
                </Text>
                {!q && (
                  <Note style={{ textAlign: "center" }}>
                    Rekaman dan transkrip final Anda akan tersimpan rapi di
                    perangkat ini.
                  </Note>
                )}
              </View>
            ) : (
              <View style={groupCard}>
                {filteredItems.map((m, idx) => (
                  <React.Fragment key={m.id}>
                    {idx > 0 && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: theme.divider,
                          marginLeft: 66,
                        }}
                      />
                    )}
                    <Pressable
                      onPress={() => open(m)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingHorizontal: 16,
                        paddingVertical: 15,
                        gap: 14,
                      }}
                    >
                      <IconWell
                        icon={m.source ? FileAudio : FileText}
                        color={m.unfinished ? theme.amber : theme.accent}
                        bg={m.unfinished ? theme.amberSoft : theme.accentSoft}
                        size={38}
                        iconSize={18}
                      />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text
                          style={{
                            fontWeight: "600",
                            fontSize: 16,
                            letterSpacing: -0.3,
                            color: theme.ink,
                          }}
                          numberOfLines={1}
                        >
                          {m.title}
                        </Text>
                        <Text
                          style={{
                            fontSize: 13,
                            color: theme.muted,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {date(m.id)} · {time(m.duration)}
                        </Text>
                        <View style={{ alignSelf: "flex-start", marginTop: 2 }}>
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: "600",
                              color: m.unfinished ? theme.amber : theme.accent,
                              backgroundColor: m.unfinished
                                ? theme.amberSoft
                                : theme.accentSoft,
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                              borderRadius: 999,
                              overflow: "hidden",
                            }}
                          >
                            {m.unfinished
                              ? "Tidak lengkap"
                              : m.pending
                                ? "Tertunda"
                                : m.source || (!m.owner && m.parts)
                                  ? "Audio"
                                  : m.lines.length + " segmen"}
                          </Text>
                        </View>
                      </View>
                      <ChevronRight size={17} color={theme.tertiary} />
                    </Pressable>
                  </React.Fragment>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <View
        style={{
          flexDirection: "row",
          flexShrink: 0,
          backgroundColor: "#FFFFFF",
          borderTopColor: "#DCE2EA",
          borderTopWidth: 1,
          paddingHorizontal: 16,
          paddingVertical: 8,
        }}
      >
        {[Mic, History, Settings2].map((Icon, i) => {
          const selected = tab === i;
          return (
            <Pressable
              key={i}
              onPress={() => go(i)}
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 8,
                borderRadius: 22,
                gap: 3,
                backgroundColor: selected ? theme.accentSoft : "transparent",
              }}
            >
              <Icon
                size={20}
                color={selected ? theme.accent : theme.muted}
                strokeWidth={selected ? 2.3 : 1.9}
              />
              <Text
                style={{
                  fontSize: 11.5,
                  letterSpacing: -0.1,
                  color: selected ? theme.accent : theme.muted,
                  fontWeight: selected ? "600" : "500",
                }}
              >
                {tabs[i]}
              </Text>
            </Pressable>
          );
        })}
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
  return (
    <View style={{ gap: 14 }}>
      {data.map((l, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: theme.accent,
              fontVariant: ["tabular-nums"],
            }}
          >
            {time(l.t)}
          </Text>
          <Text
            style={{
              fontSize: 16,
              lineHeight: 23,
              letterSpacing: -0.2,
              color: theme.ink,
            }}
          >
            {l.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

registerRootComponent(() => (
  <SafeAreaProvider>
    <StatusBar barStyle="dark-content" />
    <App />
  </SafeAreaProvider>
));
