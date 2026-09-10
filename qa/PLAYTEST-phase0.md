> TARİHSEL: Ekli arşivden gelen Phase 0 raporu. Güncel kabul CURRENT-STATUS.md; bu belgedeki başarı iddiaları bugünkü teslimin kanıtı değildir.

# KIYI — PHASE 0 PLAYTEST RAPORU (§15)

> **DÜRÜSTLÜK NOTU (§33):** Bu rapor **insan playtest'i değildir.** §15'teki oyuncu profilleri, otomatik tarayici koşuları (Playwright + gerçek klavye olayları) ve offline fizik sweep'leri üzerinden *davranışsal* olarak modellenmiştir. "Eğlenceli mi?" sorusuna (§52) yalnızca insan cevap verebilir; GATE C bu nedenle açık bırakılmıştır.

Ortam: Linux Chromium + SwiftShader, 1280×720 · Build `kiyi.html` 114 372 bayt

---

## 1. FIRST-TIME PLAYER

**Senaryo:** Menü → araç seç → free roam → ilk duvar çarpması.

| Gözlem | Sonuç |
|---|---|
| Menü açılıyor, `#play` tıklanabilir | ✅ (`01-menu.png`) |
| İlk çarpmada ne olduğu anlaşılıyor mu? | ✅ flash + vignette + 4 ses shot'ı + 49 partikül + kamera sarsintisi aynı anda tetiklendi |
| Çarpma sonrası oyuncu "ne yapacağını bilemez" durumda kalıyor mu? | ❌ hayır — 0.83 s'de kontrol geri geldi |
| Görüş kapanıyor mu? (§7.7) | ❌ hayır — tüm overlay'ler radyal, merkez şeffaf |

**Karar:** İlk çarpma okunaklı. **Eksik:** §43/§44'teki 5 dakikalık FTUE ve gameplay-içi tutorial henüz yok — PHASE 4/6 kapsamı.

---

## 2. CASUAL PLAYER

**Senaryo:** Düşük hızda şehirde dolaşıp trafiğe/duvara hafif sürtme.

| Gözlem | Sonuç |
|---|---|
| Hafif temas ceza gibi hissettiriyor mu? | ❌ hayır — LIGHT profili %5–15 hız kaybı, ekran efekti **yok**, anında toparlama |
| Sürtme sırasında araç duvara yapışıyor / dönüyor mu? | ❌ hayır — `slide()` teğetsel akışı koruyor, impact kareleri 83–84'ten 2–5'e düştü |
| Yanlışlıkla hurdaya çıkma riski | ⚠️ 10 m/s'de 5 tekrarlı temas MEDIUM 55.8 hasar üretiyor — **BUG-007** olarak kayıtlı, PHASE 1'de yumuşatılacak |

**Karar:** Akış korunuyor. Tek şikayet adresi biriken hasar hızı.

---

## 3. AGGRESSIVE PLAYER

**Senaryo:** Tam gaz duvara dalma, 10 / 20 / 30 / 40 / 55 m/s giriş.

| Giriş | Hız kaybı | Hasar | Toparlama |
|---|---|---|---|
| 10 | −39.6% | MEDIUM | 2.33 s |
| 20 | −78.0% | HEAVY | 2.77 s |
| 30 | −90.1% | TOTALLED | 2.13 s |
| 40 | −90.1% | TOTALLED | 2.03 s |
| 55 | −90.1% | TOTALLED | 2.02 s |

| Gözlem | Sonuç |
|---|---|
| Risk cezalandırılıyor mu? | ✅ evet — baseline'da her hızda sabit −62% idi, artık **hızla ölçekleniyor** |
| Ağır çarpma "ağır" hissettiriyor mu? | ✅ HEAVY/TOTAL: büyük kamera, flash/overlay, METAL_HEAVY+GLASS+BODY ses katmanı |
| Ceza adaletsiz mi? | ❌ hayır — en kötü senaryoda bile 2.8 s'de sürülebilir durum (§8.8 sınırı 10 s) |

**Karar:** Risk/ödül eğrisi artık anlamlı. PHASE 0'ın en büyük hissedilir kazanımı.

---

## 4. EXPLORER

| Gözlem | Sonuç |
|---|---|
| Free roam, 62 bina, 12 toplanabilir, 3 bölge etiketi çalışıyor | ✅ debug: `POS 5.0 / 120.2 BAKIR HAT` |
| Keşif sırasında çarpma akışı bozuyor mu? | ❌ hayır |
| Dünya doluluk hissi | ⚠️ değişmedi — şehir zenginleştirmesi PHASE 3 kapsamı |

---

## 5. SPEEDRUNNER

| Gözlem | Sonuç |
|---|---|
| Circuit + 3 AI çalışıyor | ✅ `04-circuit.png`, rakip hızları 13.3 m/s, pozisyon 4 |
| Ghost kaydet/oynat + respawn geçersizleştirme | ✅ `test-browser.cjs` blokları PASS |
| Çarpma artık tur zamanını anlamlı şekilde etkiliyor mu? | ✅ evet — hıza bağlı kayıp sayesinde temiz sürüş ödüllendiriliyor |
| Duvarı hızlanma için "kullanma" istismarı | ❌ bulunamadı — `retention` üst sınırı `1 - minLoss`, hız enjeksiyonu yok |

---

## 6. MOBILE PLAYER

| Gözlem | Sonuç |
|---|---|
| Portrait 412×915 | ✅ layout bozulmuyor (`05-portrait.png`) |
| Landscape 915×412 | ✅ layout bozulmuyor (`06-landscape.png`) |
| Dokunmatik kontroller | ⚠️ `[data-input]` pointer yolu mevcut ve kodda korundu; **gerçek cihazda test edilmedi** |
| Haptic | ⚠️ `haptic()` `navigator.vibrate` yolunu çağırıyor; **fiziksel titreşim doğrulanamadı** |
| Mobil FPS | ❌ **ölçülmedi.** §15.1 hedefi (30 min / 60 ideal) doğrulanmamıştır |

---

## 7. CONTROLLER PLAYER

| Gözlem | Sonuç |
|---|---|
| Analog trigger + mock standard device | ✅ `test-browser.cjs` PASS |
| Pause sonrası nötr latch | ✅ PASS |
| Titreşim | ⚠️ `haptic()` profilleri (LIGHT/MEDIUM/HEAVY/TOTAL) tanımlı, **fiziksel kolda doğrulanmadı** |

---

## 8. ERIŞILEBİLİRLİK KONTROLÜ

| Gözlem | Sonuç |
|---|---|
| `prefers-reduced-motion` | ✅ CSS düzleştirme + `reduced` bayrağıyla kamera sarsintisi baskılanıyor |
| `settings.reducedVfx` / `shake` / `haptics` save'de | ✅ v2 şemasında mevcut, migration test edilmiş |
| Merkez görüşü kapatmama (§7.7) | ✅ tüm modlar radyal |

---

## §52 SORUSU: "Bu build öncekinden gerçekten daha eğlenceli mi?"

**Ölçülebilen kısmın cevabı: EVET, iki somut sebeple.**

1. **Çarpma artık bilgi taşıyor.** Önce her çarpma aynıydı (sabit −62%, geri bildirimsiz). Şimdi şiddet 4 kademeye ayrılıyor ve kamera/ses/ekran/partikül/hasar aynı anda konuşuyor.
2. **Duvara yapışma hissi gitti.** 83–84 karelik tekrar eden temas patlaması 2–5 kareye düştü; araç artık duvar boyunca kayıyor, dönmüyor.

**Ölçülemeyen kısmı: insan playtest'i olmadan cevaplanamaz.** GATE C açık bırakıldı.
