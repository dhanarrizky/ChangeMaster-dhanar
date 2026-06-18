# ChangeMaster-dhanar

[🇬🇧 English](#english) | [🇮🇩 Indonesia](#indonesia)

---

<a id="english"></a>
# 🇬🇧 English Version

ChangeMaster-dhanar is a Visual Studio Code extension designed to track code changes in real-time as you type, without relying on Git or any external APIs. This extension brings an *inline-editing* experience similar to the Antigravity features, powered by a highly precise internal *Myers Diff* engine.

## Key Features
- **Real-Time Diff Tracking:** Tracks additions, deletions, and modifications of every line of code in real-time with visual highlights (red for deleted, green for added).
- **Inline Accept / Reject:** You can Accept or Reject changes per block/line via *CodeLens* buttons directly above the code.
- **Smart Floating Toolbar:** Automatically displays a toolbar at the bottom-left corner of the editor when pending changes exist. You can navigate between changes and accept/reject the change at your current cursor position.
- **Surgical Baseline Patch:** Ensures that accepting one change will not affect or corrupt other pending changes or unchanged lines.
- **Sidebar Changes Explorer:** Displays a complete list of pending changes in the VS Code Activity Bar for easy navigation.

---

## Installation Guide

The extension has already been built and packaged into a `.vsix` file (`changemaster-dhanar-1.0.0.vsix`), making it incredibly easy to install.

### Method 1: Using the Terminal (Fastest)
1. Open the terminal inside VS Code (shortcut: `` Ctrl + ` ``).
2. Ensure you are in the project directory (`/home/dhanar/dhanar-rizky-krisnadhy/pak_arif/extension`).
3. Run the following command:
   ```bash
   code --install-extension changemaster-dhanar-1.0.0.vsix
   ```
4. Done! Restart (Reload Window) your VS Code if necessary.

### Method 2: Using the Extensions Panel (GUI)
1. Open the **Extensions** panel in VS Code (on the left sidebar) or use the shortcut `Ctrl + Shift + X`.
2. Click the three dots icon (`...`) at the top right corner of the *Extensions* panel.
3. Select the **Install from VSIX...** option.
4. A file explorer window will appear. Locate and select the `changemaster-dhanar-1.0.0.vsix` file inside this extension folder.
5. Wait until a success notification appears in the bottom right corner indicating the installation is complete.

---

## How to Use
1. Open any file in VS Code (e.g., a TypeScript or text file).
2. Start typing, adding, or deleting text.
3. You will immediately see *ghost text* appear when you delete code, and green highlighted lines for new code.
4. Notice the bottom-left corner of your screen. The navigation and action toolbar (*Accept/Reject*) will automatically appear.
5. Use `Ctrl + Enter` (Accept) or `Ctrl + Left Arrow` (Reject) to control the change when your cursor is near the modified text.

---

## Development Guide
If you want to develop or re-compile the source code of this extension:
1. Install dependencies: `npm install`
2. Run the compilation: `npm run compile`
3. Run the Automated Tests: `node test/run.js`
4. Press the `F5` key in VS Code to start live debugging.
5. To re-package the `.vsix` file, use the command: `npx vsce package`

<br><br>

---

<a id="indonesia"></a>
# 🇮🇩 Versi Indonesia

ChangeMaster-dhanar adalah ekstensi Visual Studio Code untuk melacak perubahan kode secara *real-time* saat Anda mengetik, tanpa menggunakan Git ataupun API eksternal. Ekstensi ini menghadirkan pengalaman *inline-editing* seperti fitur Antigravity dengan engine *Myers Diff* internal yang sangat presisi.

## Fitur Utama
- **Real-Time Diff Tracking:** Melacak penambahan, penghapusan, dan modifikasi setiap baris kode secara *real-time* dengan warna (merah untuk yang dihapus, hijau untuk yang ditambah).
- **Inline Accept / Reject:** Anda bisa menerima (*Accept*) atau menolak (*Reject*) perubahan per blok/baris melalui tombol *CodeLens* langsung di atas kode.
- **Floating Toolbar Pintar:** Menampilkan *toolbar* secara otomatis di sudut kiri bawah jika terdapat perubahan. Anda bisa navigasi antar perubahan dan menerima/menolak perubahan yang berada di kursor.
- **Surgical Baseline Patch:** Memastikan bahwa menerima (*Accept*) satu perubahan tidak akan merusak baris atau perubahan tertunda lainnya.
- **Sidebar Changes Explorer:** Menampilkan seluruh daftar perubahan (pending changes) di VS Code Activity Bar untuk kemudahan navigasi.

---

## Cara Instalasi Ekstensi

Ekstensi ini sudah dibuild dan dipaket menjadi file `.vsix` (`changemaster-dhanar-1.0.0.vsix`), sehingga Anda dapat memasangnya dengan sangat mudah.

### Metode 1: Menggunakan Terminal (Paling Cepat)
1. Buka terminal di VS Code (shortcut: `` Ctrl + ` ``).
2. Pastikan Anda berada di direktori project ini (`/home/dhanar/dhanar-rizky-krisnadhy/pak_arif/extension`).
3. Jalankan perintah berikut:
   ```bash
   code --install-extension changemaster-dhanar-1.0.0.vsix
   ```
4. Selesai! Restart (Reload Window) VS Code Anda bila diperlukan.

### Metode 2: Menggunakan Panel Extension (GUI)
1. Buka panel **Extensions** di VS Code (sebelah kiri layar) atau gunakan shortcut `Ctrl + Shift + X`.
2. Klik ikon titik tiga (`...`) di bagian pojok kanan atas dari panel *Extensions*.
3. Pilih opsi **Install from VSIX...**.
4. Akan muncul jendela penjelajah file. Cari dan pilih file `changemaster-dhanar-1.0.0.vsix` yang ada di dalam folder ekstensi ini.
5. Tunggu hingga muncul notifikasi sukses di pojok kanan bawah yang menandakan instalasi berhasil.

---

## Cara Penggunaan
1. Buka file apapun di VS Code (contohnya file TypeScript atau teks).
2. Mulai ubah, ketik teks baru, atau hapus teks.
3. Anda akan langsung melihat teks bayangan (*ghost text*) muncul bila Anda menghapus teks, dan baris hijau untuk teks baru.
4. Perhatikan juga bagian pojok kiri bawah layar Anda. Tombol navigasi dan aksi (*Accept/Reject*) akan muncul secara otomatis.
5. Gunakan `Ctrl + Enter` (Accept) atau `Ctrl + Left Arrow` (Reject) untuk mengontrol perubahan saat kursor berada di dekat teks yang berubah tersebut.

---

## Cara *Development* (Bagi Developer)
Jika Anda ingin mengembangkan atau meng-compile ulang kode dari ekstensi ini:
1. Jalankan instalasi module: `npm install`
2. Jalankan perintah compile: `npm run compile`
3. Jalankan Automated Test: `node test/run.js`
4. Tekan tombol `F5` di dalam VS Code untuk melakukan *debugging* secara live.
5. Untuk mempaket ulang file `.vsix` yang baru, gunakan perintah: `npx vsce package`
