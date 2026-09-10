# KIYI — PHASE 0 GATE DURUMU (§34)

Build: `kiyi.html` 114 372 bayt · Fizik: `arcade-3` · Save: `SAVE_VERSION = 2`
Test toplamı: **107 PASS / 0 FAIL** (core 30, v2 15, browser 15, collision 22, feedback 14, save-migration 11)
Ölçüm ortamı: Linux Chromium + SwiftShader (GPU yok). Fiziksel cihaz ve Windows test edilmedi.

---

## GATE A — FUNCTIONAL ✅ GEÇTİ

| Kriter | Kanıt |
|---|---|
| Oyun açılıyor, menü → yarış → sonuç akışı çalışıyor | `test-browser.cjs` 15/15 PASS, `01-menu.png`, `04-circuit.png` |
| 4 çarpışma tipi tanımlı ve ayrı katsayılı (§7.2) | probe `wiring.collisionTypes = [VEHICLE_VEHICLE, VEHICLE_STATIC, VEHICLE_TRAFFIC, VEHICLE_WORLD]` |
| Çarpışma parametreleri hesaplanıyor (§7.3) | `contact()` → `approachSpeed / angleFactor / impactAngle / massRatio / normal` |
| Merkezi feedback event sistemi (§7.5) | `feedback.js` `Bus`; canlı koşu `feedbackLog = [COLLISION_HEAVY, COLLISION, COLLISION_LIGHT, COLLISION]` |
| Hasar state machine (§7.10) | NONE→LIGHT→MEDIUM→HEAVY→TOTALLED; yarış içi otomatik geri düşüş yok |
| Save v1→v2 migration (§22) | `test-save-migration.cjs` 11/11 PASS, backup→validate→recover doğrulandı |

## GATE B — STABLE ✅ GEÇTİ

| Kriter | Kanıt |
|---|---|
| Çarpışma sonrası fizik stabil | Offline sweep 5 hızda: `endSpeed` 4.37–8.4, sonsuz itme/teleport yok |
| Tekrar eden temas patlaması giderildi | Impact kareleri **83–84 → 2–5** (`slide()` cooldown geçidi) |
| Kamera stabil | `Shake.update` falloff ile sıfıra iner; §39 aşırı sarsıntı yok |
| Kontrol geri kazanımı | 2.02–2.77 s (offline), 0.83 s (canlı MEDIUM) — §8.8 "10 sn kontrolsüz" ihlali yok |
| Regresyon yeşil | 107/0, mevcut hiçbir özellik kaybedilmedi (§1) |
| Konsol hatası yok | probe `logs: []` |
| Bozuk save kurtarma | backup→validate→recover; sessiz silme yok |

## GATE C — FUN ⚠️ KISMİ (PHASE 1'e devredildi)

| Kriter | Durum |
|---|---|
| Hız kaybı yaklaşma hızıyla ölçekleniyor (§7.4) | ✅ −39.6% → −90.1% (baseline sabit −62% idi) |
| Küçük çarpmalar "kontrolüm gitti" hissi vermiyor | ✅ LIGHT: %5–15 kayıp, ekran efekti yok, anında toparlama |
| Ağır çarpma "ağır" hissettiriyor | ✅ flash + vignette + grayscale, 4 ses shot'ı, 49 partikül, kamera 0.35/0.45 s |
| Playtest ile doğrulanmış eğlence | ⚠️ Yalnızca otomatik profiller; **insan playtest yapılmadı** |
| Araç kimliği farkı | ⚠️ PHASE 2/5 kapsamı; şu an kütle farkı (1180/1430/1290) girdi olarak devrede |

**Karar:** §52 sorusu insan testi olmadan kapatılamaz — dürüstlük gereği açık bırakıldı.

## GATE D — POLISHED ⚠️ KISMİ

| Kriter | Durum |
|---|---|
| Ekran geri bildirimi merkez görüşü kapatmıyor (§7.7) | ✅ tüm katmanlar radyal, merkez şeffaf (`03-collision.png`) |
| `prefers-reduced-motion` desteği | ✅ CSS düzleştirme + `reduced` bayrağıyla shake baskılama |
| Görsel hasar (§8.9) | ❌ PHASE 1 — vertex offset hasar modeli henüz yok |
| Damage VFX katmanları (§8.10) | ⚠️ spark/smoke var; TOTAL için kalıcı motor dumanı yok |
| Ses katmanları (§7.8) | ✅ 6 kategori, şiddete göre volume + pitch |

## GATE E — PERFORMANCE ✅ ŞARTLI GEÇTİ

| Kriter | Ölçüm |
|---|---|
| Draw call regresyonu yok | Free roam **14 → 14**, circuit **33 → 33** |
| Çarpışma anı draw artışı | idle 15 → tepe **18** (+3; bütçe +2). 2 partikül geçişi + aktif nitro alevi. P4 kaydedildi |
| Partikül bütçesi | tepe 42 / kapasite 384, **dropped 0** |
| Heap | 10 MB → 10 MB |
| Buffer | +82 944 bayt tek seferlik ParticlePool buffer'ı (kare başına tahsis değil) |
| Frame başına allocation | Render yolunda ~0 (matris ring + SoA partikül + spread'lerin kaldırılması) |
| **FPS hedefi** | ❌ **DOĞRULANMADI.** SwiftShader; 60 FPS / mobil 30 FPS iddiası §33 gereği yapılmıyor |

## GATE F — INTEGRATED ✅ GEÇTİ

| Kriter | Kanıt |
|---|---|
| Tüm modüller tek build'de | `build.py` → core, feedback, systems, models, renderer, app → 114 372 bayt |
| Sözdizimi | `node --check` 6/6 temiz |
| Test altyapısı korundu ve genişletildi (§2) | Hiçbir test silinmedi; 55 → 107 blok |
| Görsel QA (§30) | 6 ekran görüntüsü: menü, free roam+debug, çarpışma, circuit, portrait, landscape |
| Debug overlay (§23) | `?debug=1`: FPS/frame/speed/pos/district/surface/race/damage/hits/recover/draws/tris/particles/last |

---

## PHASE 0 SONUÇ

**GATE A, B, E (şartlı), F GEÇTİ · GATE C ve D kısmi.**

PHASE 0'ın tanımlı hedefi — *"çarpışmalar teknik olarak sağlam"* (§7) — karşılanmıştır. GATE C'nin insan playtest'i ve GATE D'nin görsel hasar maddesi PHASE 1'e devredilmiştir. §29 gereği açık P0/P1 bulunmadığı için PHASE 1'e geçiş serbesttir.
