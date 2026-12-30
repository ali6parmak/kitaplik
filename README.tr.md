# Kitaplık

[English](README.md) | **Türkçe**

[![Son sürüm](https://img.shields.io/github/v/release/ali6parmak/kitaplik?label=s%C3%BCr%C3%BCm)](https://github.com/ali6parmak/kitaplik/releases/latest)
[![Platformlar](https://img.shields.io/badge/platformlar-Windows%20%7C%20macOS%20%7C%20Linux-4c6ef5)](#kurulum)
[![Yerel öncelikli](https://img.shields.io/badge/gizlilik-yerel%20%C3%B6ncelikli%2C%20%C3%A7evrimd%C4%B1%C5%9F%C4%B1-2f9e44)](#veri-ve-gizlilik)

**Kitaplık**, Windows, macOS ve Linux için gizlilik odaklı, yerel öncelikli bir kişisel kütüphane ve e-kitap okuyucudur; tarayıcıda da çalışır. PDF, EPUB, CBZ çizgi roman, Markdown ve TXT dosyalarını ayrı kütüphanelerde toplayın; kitapları ahşap bir rafta görün, sakin bir sayfa veya kaydırma görünümünde okuyun, vurgulayın ve not alın. Kendi kitaplarınızı kitap benzeri bir düzenleyicide yazıp PDF olarak dışa aktarabilir, tüm uygulamayı size uyan bir temayla giydirebilirsiniz.

[**En son sürümü indir**](https://github.com/ali6parmak/kitaplik/releases/latest) · [Ekran görüntüleri](#ekran-görüntüleri) · [Özellikler](#neler-var) · [Kurulum](#kurulum) · [Geliştirme](#geliştirme) · [Gizlilik](#veri-ve-gizlilik) · [English README](README.md)

Arayüz hem Türkçe hem İngilizce kullanılabilir; kaynak kod ve ayrıntılı teknik belgeler İngilizcedir. Bu Türkçe README, uygulamayı hızlıca tanıtmak ve kurulumu anlatmak için hazırlandı.

## Öne çıkanlar

- **Tek yerde kişisel kütüphane:** PDF, EPUB, CBZ, Markdown, TXT ve kendi yazdığınız kitaplar.
- **Yerel öncelikli ve gizli:** hesap, bulut senkronizasyonu, reklam veya takip yoktur; kütüphane verileri bilgisayarınızda tutulur.
- **Sakin okuma:** tek sayfa, sürekli kaydırma ve çift sayfa görünümleri; temaya uyumlu PDF görünümü; on iki tema; vurgular, notlar, yer imleri ve tam metin arama.
- **Tıklanabilir PDF bağlantıları:** dış bağlantılar sistem tarayıcınızda açılır, PDF içi bağlantılar hedef sayfaya gider. PDF dosyası değiştirilmez.
- **İzlenen kelimeler:** bir karakter adını ya da sık geçen bir terimi renge bağlayın; PDF, EPUB, Markdown, TXT ve yazılı kitaplarda tüm tam kelime eşleşmeleri aynı renkle işaretlensin.
- **Yazma stüdyosu:** kitap benzeri sayfalanmış düzenleyici, Bionic okuma ve A4/A5 PDF dışa aktarma.
- **Masaüstü uygulamaları:** Windows/macOS için Tauri v2; Linux için sistem Chromium’unu kullanan küçük bir Rust başlatıcı. Masaüstü uygulamada Electron veya gömülü Node çalışma zamanı yoktur.

## Ekran görüntüleri

Ekran görüntüleri geçici demo verileriyle alınmıştır.

| Kitaplık rafı | Yazıcı |
| --- | --- |
| ![Kitaplık rafı](docs/screenshots/library.png) | ![A4 sayfalarda kitap yazma](docs/screenshots/writer.png) |
| **Izgara görünümü** | **Liste görünümü** |
| ![Ahşap raf olmadan kapak ızgarası](docs/screenshots/library-grid.png) | ![Kapak, başlık, yazar ve ilerleme içeren liste](docs/screenshots/library-list.png) |
| **Yıldızlı Gece teması** | **Günbatımı teması** |
| ![Yıldızlı Gece teması](docs/screenshots/theme-starry-night.png) | ![Günbatımı teması](docs/screenshots/theme-sunset.png) |
| **PDF – çift sayfa** | **PDF – sürekli kaydırma** |
| ![İki sayfalık PDF görünümü](docs/screenshots/reader-pdf.png) | ![Sürekli PDF kaydırma](docs/screenshots/reader-continuous.png) |
| **PDF – tema uyumlu görünüm** | **PDF – vurgu ve not** |
| ![Yağmur temasının kâğıt ve mürekkep renkleriyle PDF sayfası](docs/screenshots/reader-pdf-theme.png) | ![PDF metnini seçme ve not ekleme araç çubuğu](docs/screenshots/reader-annotation-toolbar.png) |
| **EPUB okuyucu** | **Markdown okuyucu** |
| ![Bölüm ve görsel içeren EPUB okuma](docs/screenshots/reader-epub.png) | ![Vurgular ve not paneliyle Markdown belgesi](docs/screenshots/reader-markdown.png) |
| **Görsel alıntı** | **Alıntı kartı** |
| ![Görsel alıntı için kırpma alanı](docs/screenshots/visual-quote.png) | ![Alıntı, kitap adı ve yazar içeren krem renkli alıntı kartı](docs/screenshots/quote-card.png) |

Daha fazla ekran görüntüsü ve ayrıntılı açıklamalar [İngilizce README](README.md) içinde.

## Neler var?

- **Kütüphaneler ve raf:** istediğiniz kadar kütüphane oluşturun; kitapları taşıyın, etiketleyin, favorilere ekleyin, sıralayın ve toplu işlemlerle yönetin. Raf, ızgara ve liste görünümleri arasında geçin.
- **Format desteği:** PDF, EPUB, CBZ çizgi romanları, Markdown, TXT ve kendi yazdığınız kitaplar. Kapaklar PDF/EPUB/CBZ dosyalarından veya oluşturduğunuz kapaklardan gelir.
- **Okuma:** PDF’de tek sayfa, sürekli kaydırma ve çift sayfa; EPUB, Markdown ve TXT için yeniden akıtılan metin. Metin seçme, kopyalama, vurgulama, not ekleme, sayfa yer imleri ve belge içi arama.
- **Temaya uyumlu PDF görünümü:** Belge, Temaya uyumlu, Sepya ve Gece modları ile tema yoğunluğu. Renkli metinler ve bağlantılar koyu temalarda okunaklı kalır; renkli görseller kendi paletlerini korur.
- **Tıklanabilir PDF bağlantıları:** `http`, `https`, `mailto` ve `tel` bağlantıları sistem tarayıcısında açılır; iç bağlantılar ilgili sayfaya atlar.
- **İzlenen kelimeler:** üst çubuktaki **Kelimeler** düğmesinden karakter adları veya tekrar eden terimler ekleyip dört vurgu renginden birini seçin. Eşleşmeler büyük/küçük harf ve Türkçe karakter farkı gözetmeden, tam kelime olarak PDF, EPUB, Markdown, TXT ve yazılı kitaplarda işaretlenir. Metin seçildiğinde araç çubuğundaki **Kelimeyi izle** düğmesi seçimi hazır doldurur. Kelimeler kitap başına `library.json` içinde saklanır, not listesine karışmaz ve yedeklere dahil olur.
- **Temalar:** Sakura, Yağmur, Catppuccin Mocha, Kış, Yıldızlı Gece, Sonbahar, Yaz, Günbatımı, Bahar ve daha fazlası; hareketli arka planlar ve sakin bir okuma alanı.
- **Diller:** Türkçe ve İngilizce arayüz.
- **Arama:** kitap adı, yazar, etiket, vurgu, not ve kitap metinlerinde yerel arama; not ve metin sonuçlarına atlayarak ilerleme.
- **Yazma ve dışa aktarma:** sayfalanmış kitap düzenleyicisi, Bionic okuma isteğe bağlı, A4/A5 PDF dışa aktarma.
- **Alıntılar:** alıntı kartları oluşturup PNG olarak indirin veya panoya kopyalayın; PDF/CBZ sayfalarından görsel alıntı seçin.
- **Yedekleme:** tüm kütüphaneyi tek ZIP dosyası olarak dışa aktarın ve geri yükleyin; geri yüklemeden önce güvenlik yedeği alınır.
- **Güncellemeler:** masaüstü uygulamaları GitHub Releases üzerinden yeni sürümü denetler.

Ayrıntılı özellik listesi, veri biçimi ve sınırlamalar için [İngilizce README](README.md#whats-inside).

## Kurulum

Hazır paketleri [GitHub Releases](https://github.com/ali6parmak/kitaplik/releases/latest) sayfasından indirin:

| Platform | Dosya | Notlar |
| --- | --- | --- |
| Windows | `Kitaplik_<sürüm>_x64-setup.exe` veya `Kitaplik_<sürüm>_x64_en-US.msi` | WebView2 Runtime ve Visual Studio C++ çalışma zamanı gerekebilir; genellikle Windows 10/11’de WebView2 hazırdır. İlk kurulumda SmartScreen uyarısı çıkabilir. |
| macOS | `Kitaplik_<sürüm>_aarch64.dmg` veya `Kitaplik_<sürüm>_x64.dmg` | Apple Silicon ve Intel için ayrı DMG. Uygulama noterlenmediği için ilk açılışta Gatekeeper uyarısı çıkabilir. |
| Linux | `Kitaplik-<sürüm>-x86_64.AppImage` veya `kitaplik-linux-x86_64` | Sistemde Chromium, Chrome, Brave veya Edge bulunmalıdır. Tarayıcı kurulu değilse uygulama varsayılan tarayıcıda açılır. |

Linux AppImage FUSE olmadan çalıştırılamıyorsa `--appimage-extract-and-run` seçeneğini kullanabilirsiniz:

```bash
chmod +x Kitaplik-0.1.4-x86_64.AppImage
./Kitaplik-0.1.4-x86_64.AppImage
# FUSE yoksa:
./Kitaplik-0.1.4-x86_64.AppImage --appimage-extract-and-run
```

Linux’ta kalıcı kurulum için kaynaktan derledikten sonra `linux-launcher/install.sh` betiği kullanılabilir. Ayrıntılar için [İngilizce README](README.md#linux-system-chromium-launcher) sayfasına bakın.

> Masaüstü paketleri dosya imzalama sertifikasıyla imzalanmadığı için ilk açılışta işletim sistemi uyarısı görebilirsiniz. Güncelleme paketleri Tauri imzasıyla doğrulanır.

## Güncellemeler

- **Linux başlatıcı:** açılıştan sonra ve daha sonra 6 saatte bir yeni sürümü denetler; uygun paketi indirip SHA-256 ile doğrular. Yeni sürüm uygulamayı kapatıp yeniden açtığınızda devreye girer. Denetimi kapatmak için `KITAPLIK_AUTO_UPDATE=0`.
- **Windows/macOS:** Tauri güncelleyicisi `latest.json` üzerinden yeni sürümü denetler, arka planda indirir ve “Yeniden başlat” bildirimi gösterir.
- **Tarayıcı modu:** uygulama içi güncelleme yoktur; sunucuyu ve istemciyi kendiniz güncellersiniz.

Linux başlatıcının uygulamayı güncelleyebilmesi için AppImage veya kullanıcı dizinindeki kopyanın yazılabilir olması gerekir.

## Geliştirme

Gereksinimler:

- Node.js 20.19 veya üzeri, npm
- Masaüstü (Tauri) derlemesi için Rust 1.94+ ve platform araçları
- Linux başlatıcı için Rust/Cargo ve sistemde Chromium tabanlı bir tarayıcı
- Tarayıcı modu PDF kapağı için isteğe bağlı Poppler (`pdfinfo`, `pdftoppm`)

```bash
npm install

# Tarayıcı modu: API + Vite (http://localhost:5173)
npm run dev

# Üretim derlemesi ve sunucu (http://localhost:3001)
npm run build
npm start

# Masaüstü (Windows/macOS; Linux’ta deneysel Tauri)
npm run desktop:dev
npm run desktop:build

# Linux Chromium başlatıcı
npm run linux:build
npm run linux:appimage

# Testler
npm test
npm run test:e2e
```

Windows/macOS depolama ve dosya seçicileri Tauri eklentileriyle, Linux başlatıcı ise yerel HTTP köprüsüyle çalışır. Kurulu masaüstü uygulamasında Node veya Electron yoktur.

Sürüm yükseltme:

```bash
npm run version:bump -- 0.2.0
git add -A
git commit -m "Release v0.2.0"
git tag v0.2.0
git push origin main --tags
```

`v*` etiketi release iş akışını başlatır; etiket sürümü tüm sürüm dosyalarıyla doğrulanır, Windows/macOS/Linux paketleri üretilir ve yayın oluşturulur.

## Veri ve gizlilik

- Kitaplık verileriniz işletim sisteminin uygulama veri klasöründe tutulur: `library.json`, kitap dosyaları, kapaklar, çıkarılmış belgeler ve yedekler.
- Windows: `%APPDATA%\com.kitaplik.reader\data`
- Linux: `~/.local/share/com.kitaplik.reader/data`
- macOS: `~/Library/Application Support/com.kitaplik.reader/data`
- Tarayıcı modunda veriler sunucuyu çalıştırdığınız klasördeki `data/` dizinindedir.
- Hesap, bulut senkronizasyonu, reklam veya analitik yoktur. Güncelleme denetimi ve kullanıcının tıkladığı dış bağlantılar dışında uygulama dışa veri göndermez.
- Ayrıntılı veri biçimi ve yedekleme davranışı [İngilizce README](README.md#data-and-configuration) sayfasında.

## Mimari özeti

| Katman | Seçim |
| --- | --- |
| Arayüz | React 19, TypeScript, Vite, React Router; el yazımı CSS |
| PDF | PDF.js; tema uyumlu renk dönüşümü ve tıklanabilir bağlantı katmanı |
| Masaüstü | Windows/macOS: Tauri v2 (Rust); Linux: sistem Chromium’unu kullanan Rust başlatıcı |
| Yerel çekirdek | Tarayıcıyla uyumlu TypeScript depolama, içe aktarma, arama, düzenleme ve yedekleme |
| Belge formatları | PDF.js, `fflate`, `fast-xml-parser`, `cheerio`, `sanitize-html`, `markdown-it` |
| Yazma | Tiptap 3; sayfalama ve A4/A5 PDF dışa aktarma |
| Veri | JSON dizini ve diskteki dosyalar; harici veritabanı veya servis yok |

Tüm teknik ayrıntılar, klasör yapısı ve API taslağı için [İngilizce README](README.md#how-it-works).

## Bilinen sınırlamalar

- Android planlanıyor ancak henüz paketlenmedi.
- PDF içindeki vurgu ve notlar içe aktarılmaz, düzenlenen notlar PDF dosyasına geri yazılmaz; uygulama içi vurgu/notlar `library.json` içinde tutulur.
- İzlenen kelimeler PDF’lerde metin katmanına dayanır; metni olmayan taranmış/görüntü tabanlı PDF’lerde otomatik vurgu yapılamaz.
- Tema uyumlu PDF görünümü bir okuma katmanıdır; PDF’yi yeniden akıtmaz veya OCR yapmaz.
- CBZ okuyucu yalnızca görsel sayfaları destekler; metin araması, seçim veya not yoktur.
- Yazılı kitaplarda otomatik sayfalama vardır; henüz manuel sayfa sonu veya EPUB dışa aktarma yoktur.
- Masaüstü uygulamada otomatik güncelleme vardır; Windows kod imzalama, Apple noterleme ve mağaza dağıtımı henüz yapılandırılmadı.
- Daha fazlası: [Current boundaries](README.md#current-boundaries-and-ideas-for-the-next-round).

## Bağlantılar

- [GitHub Releases](https://github.com/ali6parmak/kitaplik/releases/latest)
- [İngilizce README](README.md)
- [Sorun bildir](https://github.com/ali6parmak/kitaplik/issues)
- [Kaynak kod](https://github.com/ali6parmak/kitaplik)

## Anahtar kelimeler

yerel öncelikli kütüphane, çevrimdışı kişisel kütüphane, kütüphane yönetimi, e-kitap okuyucu, PDF okuyucu, EPUB okuyucu, CBZ çizgi roman okuyucu, Markdown okuyucu, TXT okuyucu, vurgulama, not alma, izlenen kelimeler, karakter takibi, kitap yazma, PDF dışa aktarma, temalı okuyucu, masaüstü uygulaması, Windows, macOS, Linux, Tauri v2, React, TypeScript, Rust, kendi sunucunda barındırma.
