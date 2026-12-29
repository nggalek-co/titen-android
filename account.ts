import { useState, useRef, useEffect } from "react";
import { Platform, Linking } from "react-native";
import * as SecureStore from "expo-secure-store";
const web = Platform.OS === "web";
const origin = "https://titen.nggalek.co";
const key = "titen.device.v1";
const read = () =>
  web ? sessionStorage.getItem(key) : SecureStore.getItemAsync(key);
const write = (t) =>
  web
    ? t
      ? sessionStorage.setItem(key, t)
      : sessionStorage.removeItem(key)
    : t
      ? SecureStore.setItemAsync(key, t)
      : SecureStore.deleteItemAsync(key);
export async function api(path, token, body, method = body ? "POST" : "GET") {
  const ctl = new AbortController(),
    timeout = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch((web ? "" : origin) + "/api/" + path, {
      method,
      credentials: "omit",
      redirect: "error",
      signal: ctl.signal,
      headers: {
        ...(path === "transcription-sessions" && {
          "X-Titen-Soniox-Realtime-Model": "stt-rt-v6",
        }),
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: "Bearer " + token }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok)
      throw Object.assign(new Error("Titen HTTP " + res.status), {
        status: res.status,
      });
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}
export function useAccount() {
  const [status, set] = useState({ label: "Memeriksa akun…", waiting: true }),
    [warning, warn] = useState("");
  const token = useRef(null),
    lock = useRef(false),
    generation = useRef(0);
  async function check(t) {
    try {
      const { minutesLeft: n } = await api("heartbeat", t);
      if (!Number.isInteger(n)) throw Error();
      set({
        signed: true,
        canRecord: n >= 10,
        label: n <= 0 ? "Kredit habis" : n + " menit",
        low: n < 10,
      });
    } catch (e) {
      if ([401, 403].includes(e.status)) {
        token.current = null;
        set({ label: "Masuk ulang" });
        if ((await read()) === t) await write(null);
      } else if (e.status === 402)
        set({ signed: true, label: "Kredit habis", low: true });
      else
        set({
          signed: true,
          canRecord: true,
          label: e.status ? "Server bermasalah" : "Server tidak terjangkau",
          offline: true,
        });
    }
  }
  async function run(task) {
    if (lock.current) return;
    lock.current = true;
    warn("");
    set((s) => ({ ...s, waiting: true }));
    try {
      await task();
    } catch (e) {
      warn(e.message || "Periksa koneksi dan coba lagi.");
      set({
        signed: !!token.current,
        label: token.current ? "Periksa saldo" : "Masuk",
      });
    } finally {
      lock.current = false;
    }
  }
  function refresh() {
    return run(async () => {
      token.current = await read();
      if (token.current) await check(token.current);
      else set({ label: "Masuk" });
    });
  }
  useEffect(() => {
    refresh();
    return () => {
      generation.current++;
    };
  }, []);
  function login() {
    return run(async () => {
      const gen = ++generation.current;
      const popup = web ? window.open("about:blank", "_blank") : null;
      if (popup) popup.opener = null;
      let codeData;
      try {
        codeData = await api("device/codes", null, {
          deviceName: web ? "Titen web" : "Titen Android",
        });
      } catch {
        popup?.close();
        throw Error("Tidak dapat terhubung ke Titen. Coba lagi.");
      }
      const { code, verifyUrl, expiresInSeconds } = codeData;
      if (
        !code ||
        !(expiresInSeconds > 0 && expiresInSeconds <= 86400) ||
        !verifyUrl?.startsWith(origin + "/device?")
      ) {
        popup?.close();
        throw Error("Kode masuk tidak valid.");
      }
      const deadline = Date.now() + expiresInSeconds * 1000;
      set({ label: "Menunggu persetujuan", waiting: true, code, verifyUrl });
      if (popup) popup.location.replace(verifyUrl);
      else if (!web) await Linking.openURL(verifyUrl);
      while (Date.now() < deadline && gen === generation.current) {
        await new Promise((r) => setTimeout(r, 1000));
        if (gen !== generation.current) break;
        let result;
        try {
          result = await api("device/token", null, { code });
        } catch (e) {
          if (!e.status || e.status >= 500) continue;
          break;
        }
        if (result.pending) continue;
        if (!result.token || gen !== generation.current) break;
        await write(result.token);
        token.current = result.token;
        await check(result.token);
        return;
      }
      set({ label: "Masuk" });
      if (gen === generation.current)
        warn("Kode ditolak atau kedaluwarsa. Silakan masuk kembali.");
    });
  }
  function logout() {
    return run(async () => {
      try {
        await api("device/logout", token.current, {});
      } catch (e) {
        if (e.status !== 401)
          warn("Keluar lokal. Sesi di server belum berhasil dicabut.");
      }
      token.current = null;
      await write(null);
      set({ label: "Masuk" });
    });
  }
  return {
    ...status,
    token: token.current,
    warning,
    login,
    refresh,
    logout,
    cancel: () => {
      generation.current++;
    },
  };
}
