# Titen Mobile

Studio rapat lokal untuk Android ARM64 dan web seluler. Satu aplikasi Expo SDK 58 memakai NativeWind dan [React Native Reusables](https://reactnativereusables.com/). Button dan Text diambil dari [registry NativeWind](https://github.com/founded-labs/react-native-reusables/tree/7df9e76c65c6f866a0865aa2697635c162d3484f/packages/registry/src/nativewind/components/ui) dengan penyesuaian impor lokal. Lisensi tersedia di ui/LICENSE.

## Expo Go

Gunakan Expo Go SDK 58 dan jalankan `pnpm go`. Ponsel dan komputer harus dapat saling terhubung melalui jaringan lokal. Gunakan `pnpm dev` untuk membuka web sekaligus menyediakan QR Expo Go. Aplikasi menggunakan expo-audio untuk menangkap PCM dan expo-secure-store untuk token perangkat Android. Build native SDK 54 perlu dibuat ulang untuk SDK 58.

## Web

Gunakan Node 24 dan pnpm 12.29.0. Jalankan dari direktori ini.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Gunakan localhost atau HTTPS untuk akses mikrofon. Untuk membuat web statis dan menguji hasilnya dengan Chrome lokal serta Python 3, jalankan berikut.

```sh
pnpm build
pnpm test
```

Hasil web ada di dist. Metro meneruskan API Titen saat pengembangan. Untuk hosting statis, arahkan rute /api yang tercantum di metro.config.js ke https://titen.nggalek.co melalui reverse proxy HTTPS pada origin yang sama. Pertahankan header otorisasi dan jangan simpan token atau URL bertanda tangan di log.

Tes Node menggunakan jam sintetis. Playwright memakai mikrofon sintetis serta respons Titen dan Soniox tiruan. Tes tidak menggunakan saldo atau mengukur akurasi pengenalan suara.

## Pasang APK di ponsel Android ARM64

1. Masuk ke GitHub dan buka [Android APK](https://github.com/nggalek-co/titen-android/actions/workflows/android-apk.yml).
2. Pilih build main yang berhasil. Unduh Titen-…-arm64 di bagian Artifacts lalu ekstrak ZIP.
3. Buka berkas APK di ponsel dan pilih Instal. Jika diminta, izinkan pemasangan dari aplikasi pembuka APK. Izin tersebut bisa dimatikan kembali setelah instalasi.
4. Buka Titen, pilih Masuk lewat browser, cocokkan kode perangkat dan setujui. Kembali ke Titen untuk membuka studio.

APK dapat berjalan tanpa Expo Go atau Metro. Untuk pembaruan, gunakan APK dari build yang lebih baru dengan kunci yang sama. Jika Android menolak pembaruan karena tanda tangan berbeda dari build debug lama, simpan rekaman dan transkrip penting sebelum mencopot aplikasi lama. Mencopot aplikasi menghapus data lokal.

Workflow berjalan saat kode masuk ke main atau saat memilih Run workflow pada main. Artefak disimpan selama 30 hari. Nomor build menentukan versionCode. Signing menggunakan GitHub Actions Secrets TITEN_KEYSTORE_BASE64 dan TITEN_KEYSTORE_PASSWORD. Pertahankan kunci yang sama untuk pembaruan.

## Android dan TinyDroid

Gunakan JDK 21, Android SDK 37.0, ANDROID_HOME dan adb. Jalankan `pnpm dev:android` untuk memilih perangkat dan memasang development build dengan expo-dev-client. Setelah terpasang, gunakan `pnpm dev:metro` untuk menjalankan Metro tanpa kompilasi ulang. Ulangi build saat modul native berubah.

Jalankan [TinyDroid](https://github.com/zhinea/tinydroid) di Linux x86-64 dengan perintah berikut. Di Mac Apple Silicon gunakan mesin Linux amd64 seperti OrbStack. Jika /dev memakai tmpfs, ikuti petunjuk TinyDroid untuk memasang /dev/full asli dari devtmpfs host agar kunci satu perangkat berfungsi. Periksa ketentuan lisensi TinyDroid untuk penggunaan bisnis.

```sh
./tinydroid --serve 8080 --adb --no-stats --size 390x844 --dpi 160
```

Buka http://localhost:8080 lalu jalankan dari proyek di terminal lain.

```sh
adb devices
ANDROID_SERIAL=emulator-5554 pnpm tinydroid
```

Pilih serial TinyDroid sesuai keluaran adb devices. Skrip memeriksa model perangkat sebelum memasang APK lokal. Build release memakai kunci debug bawaan Expo untuk pengujian lokal. Jangan distribusikan sebagai APK produksi.

## Alur dan batasan

- Di Pengaturan, tes mikrofon dan putar sampel. Sampel sementara tidak masuk riwayat.
- Masuk lewat browser, setujui kode perangkat lalu kembali ke Titen. Token web berada di sessionStorage tab ini. Logout mencabut sesi perangkat dan menghapus token setempat.
- Mulai dan lanjutkan membutuhkan akun, mikrofon dan saldo minimal 10 menit. Token tersimpan memungkinkan rekaman lokal ketika server tidak terjangkau. Respons 401 atau 403 saat memeriksa saldo meminta login ulang.
- Mode transkripsi mengirim audio ke Soniox dan teks final ke Titen. Preferensi bahasa dari akun berlaku lebih dulu. Mode audio saja menyimpan WAV di perangkat.
- Sesi baru memakai ID rapat yang sama dan batas waktu dari server. Jika koneksi Soniox v6 terputus, Titen mencoba melanjutkan selama 10 detik. Jika gagal, audio yang belum dikonfirmasi masuk antrean pemulihan. Backend memerlukan koneksi Google Drive untuk unggahan audio. Pemulihan membutuhkan token perangkat asal.
- Biarkan aplikasi terbuka di depan. Layar terkunci, penghentian proses dan panggilan telepon bisa memutus mikrofon. Setiap menit yang selesai atau dijeda disimpan sebagai WAV mono 16 kHz, sekitar 576 MB untuk lima jam. Bagian yang belum selesai bisa hilang jika aplikasi ditutup paksa. Sediakan ruang penyimpanan yang cukup.
- Riwayat di perangkat tetap tersedia setelah logout. Menghapus rapat lokal juga menghapus bagian yang belum tersinkron. Rekaman audio sistem belum didukung.
