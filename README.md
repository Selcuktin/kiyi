# 🏎️ KIYI 02 — 3D WebGL Arcade Night Racing Game

[![Live Demo](https://img.shields.io/badge/Live_Demo-kiyi.mytunnel.org-blue?style=for-the-badge&logo=cloudflare)](https://www.kiyi.mytunnel.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Pages-riviera--gp.pages.dev-orange?style=for-the-badge)](https://riviera-gp.pages.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Runtime_Dependencies-Zero%20(Pure%20WebGL%20%2B%20JS)-green?style=for-the-badge)](#)
[![Tests Passing](https://img.shields.io/badge/Suites-24%2F24%20Passing-brightgreen?style=for-the-badge)](#)

> **Pure WebGL / JavaScript 3D Arcade Night City Racing Game.**
> Zero external frameworks, zero runtime npm packages, zero 3D engine overhead. Self-contained single-file distributable (kiyi.html) with procedural physics, multi-actor traffic, AI rivals, realistic deformation damage, drift scoring, WebRTC P2P multiplayer and mobile touch controls (virtual joystick + ergonomic pedals).

---

## 🌐 Canlı Oyna / Live Demo

- **Özel Domain / Custom Domain**: [https://www.kiyi.mytunnel.org/](https://www.kiyi.mytunnel.org/)
- **Cloudflare Pages**: [https://riviera-gp.pages.dev/](https://riviera-gp.pages.dev/)
- **Yerel / Offline**: kiyi.html veya index.html dosyasını Chrome veya Edge tarayıcınızda çift tıklayarak doğrudan çalıştırabilirsiniz. İnternet, sunucu veya kurulum gerekmez.

---

## 🎮 Kontroller / Controls

| Eylem / Action | PC (Klavye) | Gamepad | Mobil / Touch |
|---|---|---|---|
| **Gaz / Accelerate** | W veya ↑ | R2 / RT | Sağ Alt Büyük Pedal (GAZ) |
| **Fren / Geri / Brake** | S veya ↓ | L2 / LT | Sağ Alt Pedal (FREN) |
| **Yönlendirme / Steer** | A/D veya ←/→ | Sol Analog | Sol Sanal Analog Joystick |
| **El Freni / Drift** | Space | A / X | Sağ Üst El Freni (〰 EL) |
| **Nitro (N₂O)** | Shift | B / ○ | Sağ Üst Parlayan N₂O Butonu |
| **Yola Dön / Reset** | R | Select / Share | Menüden / R |
| **Duraklat / Pause** | P veya Escape | Start / Options | Üst Bar (Ⅱ) Butonu |

---

## 🏗️ Mimari & Kaynak Kod Rehberi / Architecture & Codebase Map

Bu depo diğer yapay zeka sistemleri (Claude, GPT-4, Cursor vb.) ve geliştiriciler için modüler şekilde tasarlanmıştır:

| Dosya / File | Sorumluluk / Responsibility |
|---|---|
| [core.js](core.js) | Fizik motoru, araç dinamikleri (Vehicle), çarpışma katsayıları (COLLISION), yarış modları (Race), ekonomi (Progress), drift takip ve çarpan sistemi (DriftTracker), polis takip ısı seviyesi (Heat). |
| [dynamics.js](dynamics.js) | Çoklu aktörlü trafik simülasyonu (Traffic), fizik tabanlı yapay zeka rakipler (PhysicalRivals), slipstream ve rüzgar tüneli mekanikleri. |
| [renderer.js](renderer.js) | Saf WebGL 3D render boru hattı, sıfır bellek tahsisli (zero-allocation) matris halkası, 2048 kapasiteli parçacık havuzu (ParticlePool - duman, kıvılcım, nitro alevi), stabil takip kamerası (StableCamera). |
| [models.js](models.js) | Prosedürel 3D araç üretim motoru (SPECS), darbeye göre yerel poligon deformasyon hasarı (deform), GLB binary ayrıştırıcı, 3B şehir parçalama ve render yöneticisi (CityChunkManager). |
| [feedback.js](feedback.js) | Dinamik kamera sarsıntısı (shake), ekran darbe geri bildirimi (flash/outline), mobil haptik titreşim, sentezlenmiş Web Audio çarpışma ve motor sesleri. |
| [systems.js](systems.js) | Kamera interpolasyonu, rota AI yardımcıları ve kariyer hedefleri (goals). |
| [multiplayer.js](multiplayer.js) | P2P çok oyunculu: aynı tarayıcıda BroadcastChannel/localStorage, internet üzerinden WebRTC DataChannel (manuel teklif/yanıt kodu) + opsiyonel TURN. |
| [wasm.js](wasm.js) | 307 baytlık inline WebAssembly hızlandırma çekirdeği (mesafe/AABB). CSP `wasm-unsafe-eval` ile etkin; desteklenmezse sessiz JS yedeği. |
| [template.html](template.html) | HTML şablonu, minimalist yarış HUD'u, dokunmatik sanal joystick ve yarış pedalları, garaj modifiye vitrini, admin hile paneli ve şık cam CSS tasarımı. |
| [app.js](app.js) | Ana döngü (tick, hud, render), analog joystick pointer takibi, klavye/gamepad girdi örnekleme (sample), admin mod tetikleyicileri. |
| [build.py](build.py) | template.html ve JS modüllerini tek bir bağımsız kiyi.html / index.html dosyasına paketleyen derleme betiği. |
| [test-*.cjs](.) | 20 Node.js regresyon süiti + 3 Playwright tarayıcı süiti (aşağıya bakın). |

---

## 🧪 Test Süitleri / Test Suites (24)

**Node.js ünite süitleri (20):** test-core, test-v2, test-collision, test-dynamics, test-economy, test-feedback, test-hardening, test-save-migration, test-pwa-regression, test-city-pipeline, test-audio-vfx-wasm, test-vehicle-tuning, test-dynamics-heat, test-drift-admin-city, test-ui-audio, test-stars-pr-driver, test-modes-engine, test-career-boss, test-multiplayer-pro-gp, test-pro-circuit-boundaries

**Playwright tarayıcı süitleri (3, gerçek Chromium/Edge):** test-browser (15 kontrol), test-release-browser (11 kontrol), test-final-smoke (6 kontrol)

```bash
# Tek dosya kiyi.html derlemesi:
python build.py

# Ünite testleri (Node.js yeterli):
node test-core.cjs
node test-drift-admin-city.cjs
# ... (yukarıdaki liste)

# Tarayıcı testleri (bir kez): 
npm install          # sadece playwright geliştirme bağımlılığı; tarayıcı indirmesi gerekmez
# Windows'ta sistem Edge/Chrome kullan:
set CHROMIUM_PATH=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe
node test-browser.cjs
node test-release-browser.cjs
node test-final-smoke.cjs
```

> Not: Tarayıcı testleri Playwright'ın kendi Chromium indirmesini gerektirmez; `CHROMIUM_PATH` ile sisteminizdeki Edge/Chrome gösterilir.

---

## 🌍 Çok Oyunculu / Multiplayer

- **Aynı tarayıcıda (2 sekme):** Oda kodu ile otomatik eşleşme (BroadcastChannel/localStorage sinyalleşme).
- **İnternet üzerinden (farklı cihazlar):** Pro GP modu → P2P panelindeki **📡 İNTERNET** düğmesi ile manuel teklif/yanıt kodu alışverişi (WebRTC DataChannel, STUN). Host teklif üretir ve paylaşır; misafir yanıt kodu döndürür.
- **Sert NAT arkasında:** `?turn=turn:host:3478?transport=udp|kullanici|sifre` URL parametresi veya `localStorage['kiyi-turn-config']` ile TURN sunucusu eklenebilir.

---

## ⚡ Admin Test Modu (Geliştirici Araçları)

Oyun ekranının sağ üst köşesindeki **ADMIN** hap butonuna tıklayarak açabileceğiniz test araçları:
- **+100.000 / +1.000.000 Kredi Ekle**: Ekonomiyi ve yükseltmeleri test edin.
- **Tüm Araçların Kilidini Aç**: Tüm 3 spor aracı anında açar.
- **Maksimum Modifiye (Tier 3)**: Motor, lastik, fren, spoiler, tampon ve jantları en üst seviyeye taşır.
- **Ölümsüzlük (God Mode)**: Çarpışmalarda araç sıfır hasar alır.
- **Sınırsız Nitro**: Bitmeyen N₂O takviyesi.
- **Drift Koruma**: Çarpışmalarda drift combo puanlarının sıfırlanmasını engeller (yalnızca admin hilesi; normal oyuncuda kapalı başlar).
- **Bölge Işınlanma**: Kızıl Liman, Bakır Hat, Çam Sırtı, Tersane Koyu'na anında ışınlanma.

---

## 💡 Gelecek Geliştirme Önerileri / Planned Enhancements

Diğer yapay zekalar ve geliştiriciler için yol haritası:
1. **Dinamik Ön Farlar & Gece Aydınlatması**: renderer.js içerisindeki fragment shader'a aracın önünden yola vuran projektör ışık konisi eklenmesi (xenon shader mevcut; koni genişliği/enerjisi tuning).
2. **Asfalt Lastik İzleri (Skidmarks)**: Sert viraj ve drift esnasında asfaltta geçici poligonel tekerlek izleri oluşturulması.
3. **Şehir Neonları ve Reklam Panoları**: Binaların çatılarına ve cephelerine glowing neon tabelalar eklenmesi.
4. **Hız Radarları (Speed Traps)**: Uzun düzlüklerde tepe hızını kaydedip flaş patlatan ve ödül veren radar sistemleri (speedtrap modu UI'a tam bağlanacak).
5. **Polis Çakarları & Takip**: Yüksek Heat seviyesinde devriye araçlarının siren ve kırmızı-mavi tepe çakarlarıyla peşinize düşmesi (Heat sistemi mevcut; devriye görselliği eklenecek).
6. **Kariyer Genişletme**: 8 araç + parça aileleri, 4. district tam entegrasyonu, günlük görevler UI'ı ve liderlik tablosu.
