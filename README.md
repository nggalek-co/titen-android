# Titen Mobile

Studio rapat lokal untuk Android ARM64 dan web seluler. Satu aplikasi Expo SDK 54 memakai NativeWind dan [React Native Reusables](https://reactnativereusables.com/). Button dan Text diambil dari [registry NativeWind](https://github.com/founded-labs/react-native-reusables/tree/7df9e76c65c6f866a0865aa2697635c162d3484f/packages/registry/src/nativewind/components/ui) dengan penyesuaian impor lokal. Lisensi tersedia di ui/LICENSE.

## Web

Gunakan Node 22 atau 24 dan npm. Jalankan dari direktori ini.

```sh
npm ci
npm run web
```

Gunakan localhost atau HTTPS untuk akses mikrofon. Untuk membuat web statis dan menguji hasilnya dengan Chrome lokal serta Python 3, jalankan berikut.

```sh
npm run build
npm test
```

Hasil web ada di dist. Playwright menggunakan mikrofon sintetis dan peristiwa pengenalan suara tiruan. Tes ini tidak mengukur akurasi pengenalan suara.

## Android dan TinyDroid

Gunakan JDK 17, Android SDK 36, ANDROID_HOME dan adb. Modul pengenalan suara membutuhkan build native. Untuk pengembangan dengan Metro gunakan npm run android.

Jalankan [TinyDroid](https://github.com/zhinea/tinydroid) di Linux x86-64 dengan perintah berikut. Di Mac Apple Silicon gunakan mesin Linux amd64 seperti OrbStack. Jika /dev memakai tmpfs, ikuti petunjuk TinyDroid untuk memasang /dev/full asli dari devtmpfs host agar kunci satu perangkat berfungsi. Periksa ketentuan lisensi TinyDroid untuk penggunaan bisnis.

```sh
./tinydroid --serve 8080 --adb --no-stats --size 390x844 --dpi 160
```

Buka http://localhost:8080 lalu jalankan dari proyek di terminal lain.

```sh
adb devices
ANDROID_SERIAL=emulator-5554 npm run tinydroid
```

Pilih serial TinyDroid sesuai keluaran adb devices. Skrip memeriksa model perangkat sebelum memasang APK lokal. Build release memakai kunci debug bawaan Expo untuk pengujian lokal. Jangan distribusikan sebagai APK produksi.

## Alur dan batasan

- Di Pengaturan, tes mikrofon dan putar sampel. Sampel sementara tidak masuk riwayat.
- Pilih bahasa Indonesia atau Inggris. Isi judul, mulai, jeda, lanjutkan, lalu selesaikan rapat. Layanan pengenalan suara Android atau browser dapat mengirim audio ke penyedia layanan. Ketersediaan bergantung pada perangkat. Saat layanan berhenti, lanjutkan secara manual.
- Mode transkrip menyimpan teks final beserta waktu. Mode audio menyimpan berkas mikrofon setelah rapat selesai. Biarkan aplikasi terbuka. Grafik gelombang bersifat dekoratif.
- Riwayat mendukung pencarian judul dan teks, salin, berbagi jika tersedia, pemutaran audio dan penghapusan. Web juga menyediakan unduhan TXT atau audio.
- Riwayat berada di AsyncStorage dan audio berada di folder dokumen aplikasi atau IndexedDB. Menghapus data situs atau aplikasi dapat menghilangkan riwayat.
- Akun dan tagihan dibuka di Titen Web. Belum ada autentikasi perangkat, sinkronisasi, Soniox, identifikasi pembicara, pemulihan unggahan atau perekaman audio sistem.
