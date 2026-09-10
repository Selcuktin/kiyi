# 🏎️ KIYI 02 — 3D WebGL Arcade Night Racing Game

[![Live Demo](https://img.shields.io/badge/Live_Demo-kiyi.mytunnel.org-blue?style=for-the-badge&logo=cloudflare)](https://www.kiyi.mytunnel.org/)
[![Cloudflare Pages](https://img.shields.io/badge/Pages-riviera--gp.pages.dev-orange?style=for-the-badge)](https://riviera-gp.pages.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20(Pure%20WebGL%20%2B%20JS)-green?style=for-the-badge)](#)
[![Tests Passing](https://img.shields.io/badge/Tests-14%2F14%20Passing-brightgreen?style=for-the-badge)](#)

> **Pure WebGL / JavaScript 3D Arcade Night City Racing Game.**  
> Zero external frameworks, zero runtime npm packages, zero 3D engine overhead. Self-contained single-file distributable (kiyi.html) with procedural physics, multi-actor traffic, AI rivals, realistic deformation damage, drift scoring, and mobile touch controls (virtual joystick + ergonomic pedals).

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
| [
enderer.js](renderer.js) | Saf WebGL 3D render boru hattı, sıfır bellek tahsisli (zero-allocation) matris halkası, 2048 kapasiteli parçacık havuzu (ParticlePool - duman, kıvılcım, nitro alevi), stabil takip kamerası (StableCamera). |
| [models.js](models.js) | Prosedürel 3D araç üretim motoru (SPECS), darbeye göre yerel poligon deformasyon hasarı (deform), GLB binary ayrıştırıcı, 3B şehir parçalama ve render yöneticisi (CityChunkManager). |
| [eedback.js](feedback.js) | Dinamik kamera sarsıntısı (shake), ekran darbe geri bildirimi (lash/outline), mobil haptik titreşim, sentezlenmiş Web Audio çarpışma ve motor sesleri. |
| [	emplate.html](template.html) | HTML şablonu, minimalist yarış HUD\'u, dokunmatik sanal joystick ve yarış pedalları, garaj modifiye vitrini, admin hile paneli ve şık cam CSS tasarımı. |
| [pp.js](app.js) | Ana döngü (	ick, hud, 
ender), analog joystick pointer takibi, klavye/gamepad girdi örnekleme (sample), admin mod tetikleyicileri. |
| [uild.py](build.py) | 	emplate.html ve JS modüllerini tek bir bağımsız kiyi.html / index.html dosyasına paketleyen derleme betiği. |
| [	est-*.cjs](.) | 14 adet kapsamlı Node.js regresyon ve mantık test paketi (	est-drift-admin-city.cjs, 	est-dynamics.cjs, 	est-collision.cjs, 	est-economy.cjs vb.). |

---

## ⚡ Admin Test Modu (Geliştirici Araçları)

Oyun ekranının sağ üst köşesindeki **ADMIN** hap butonuna tıklayarak açabileceğiniz test araçları:
- **+100.000 / +1.000.000 Kredi Ekle**: Ekonomiyi ve yükseltmeleri test edin.
- **Tüm Araçların Kilidini Aç**: Tüm 3 spor aracı anında açar.
- **Maksimum Modifiye (Tier 3)**: Motor, lastik, fren, spoiler, tampon ve jantları en üst seviyeye taşır.
- **Ölümsüzlük (God Mode)**: Çarpışmalarda araç sıfır hasar alır.
- **Sınırsız Nitro**: Bitmeyen N₂O takviyesi.
- **Drift Koruma**: Çarpışmalarda drift combo puanlarının sıfırlanmasını engeller.
- **Bölge Işınlanma**: Kızıl Liman, Bakır Hat, Çam Sırtı, Tersane Koyu\'na anında ışınlanma.

---

## 🚀 Derleme ve Test / Build & Test

Projeyi derlemek ve testleri çalıştırmak için:

`ash
# Tek dosya kiyi.html derlemesi:
python build.py

# Tüm 14 birim testini çalıştır:
node test-core.cjs
node test-drift-admin-city.cjs
node test-collision.cjs
node test-dynamics.cjs
node test-economy.cjs
node test-feedback.cjs
node test-hardening.cjs
node test-vehicle-tuning.cjs
node test-save-migration.cjs
node test-pwa-regression.cjs
node test-city-pipeline.cjs
node test-audio-vfx-wasm.cjs
`

---

## 💡 Gelecek Geliştirme Önerileri / Planned Enhancements

Diğer yapay zekalar ve geliştiriciler için yol haritası:
1. **Dinamik Ön Farlar & Gece Aydınlatması**: 
enderer.js içerisindeki fragment shader\'a aracın önünden yola vuran projektör ışık konisi eklenmesi.
2. **Asfalt Lastik İzleri (Skidmarks)**: Sert viraj ve drift esnasında asfaltta geçici poligonel tekerlek izleri oluşturulması.
3. **Şehir Neonları ve Reklam Panoları**: Binaların çatılarına ve cephelerine glowing neon tabelalar eklenmesi.
4. **Hız Radarları (Speed Traps)**: Uzun düzlüklerde tepe hızını kaydedip flaş patlatan ve ödül veren radar sistemleri.
5. **Polis Çakarları & Takip**: Yüksek Heat seviyesinde devriye araçlarının siren ve kırmızı-mavi tepe çakarlarıyla peşinize düşmesi.
