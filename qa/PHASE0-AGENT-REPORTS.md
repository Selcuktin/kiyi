> TARİHSEL: Ekli arşivden gelen Phase 0 raporu. Güncel kabul CURRENT-STATUS.md; bu belgedeki başarı iddiaları bugünkü teslimin kanıtı değildir.

# KIYI — PHASE 0 AJAN RAPORLARI (§32 formatı)

Build: `kiyi.html` 114 372 bayt · Fizik: `arcade-3` (donduruldu, §7.1) · Save: `SAVE_VERSION = 2`
Toplam test: **107 PASS / 0 FAIL** · Açık P0/P1: **0**

---

## AGENT 03 — COLLISION & DAMAGE

**TASK:** COL-01/02/03 — §7.2/7.3/7.4 çarpışma tipleri, parametreleri, arcade impulse; §8.4/8.5/8.6 hasar bölgeleri ve etkileri.
**CHANGED FILES:** `core.js`
**WHAT CHANGED:**
- 4 çarpışma tipi: `VEHICLE_VEHICLE / VEHICLE_STATIC / VEHICLE_TRAFFIC / VEHICLE_WORLD`, her biri ayrı katsayı (`CAR_CAR .82`, `CAR_WALL 1`, `CAR_BARRIER .72`, `CAR_TRAFFIC .6`, `CAR_PROP .34`).
- `contact()`: `approach = -(rvx·nx + rvz·nz)`, `angleFactor = clamp(approach/relMag, 0, 1)`, `effective = approach × angleFactor × coefficient × massRatio`.
- 5 kademeli `classify()` (eşikler 2 / 7 / 15 / 26) → NONE/LIGHT/MEDIUM/HEAVY/TOTAL, her kademe kendi `RESPONSE` profiline sahip (`tangentKeep, restitution, yawGain, minLoss, maxLoss, recovery, damage`).
- `slide()` geçidi: `approach <= .05` veya `contactCooldown > 0` (.14 s) ise olay üretmeden yüzey boyunca kaydır.
- 8 hasar bölgesi (`FRONT/REAR/LEFT/RIGHT/ENGINE/SUSPENSION/STEERING/BODY`, 0–100), `zoneOf()` ile çarpma normalinden bölge türetimi, `class Damage` ile state machine.
- Tüm araçlara `mass` eklendi (kıvılcım 1180 / akım 1430 / yankı 1290) → `massRatio` artık gerçek.
**WHY:** Baseline'da tek bir sabit çarpışma tepkisi vardı (her hızda −62%), hasar modeli yoktu. §7.4 "eğlence gerçekçilikten önce ama akış korunsun" gereği.
**TESTS:** `test-collision.cjs` **22 PASS**; §25 matrisi **176 senaryo / 111 impact** (`qa/collision-matrix.json`); hızlar 20/50/100/150/200+ km/h × açılar 0°–180° × 4 hedef × 4 konum.
**RESULT:** ✅ Hız kaybı artık ölçekleniyor: −39.6% (10 m/s) → −78% (20) → −90.1% (30+). Impact kareleri **83–84 → 2–5**.
**PERFORMANCE:** Tahsis yok, saf skaler matematik. Draw call etkisi 0.
**KNOWN ISSUES:** BUG-007 (P3) düşük hızda tekrarlı hasar birikimi agresif.
**DEPENDENCIES:** yok.
**NEXT AGENT NOTES:** `collideWith()` V2V yanıt yolu hazır ve unit-test edilmiş ama **rakip araçlar henüz çağırmıyor** — PHASE 1 AGENT 05'in işi.

---

## AGENT 02 — VEHICLE PHYSICS

**TASK:** §7.1 fizik dondurma + çarpışmanın fizik döngüsüne doğru entegrasyonu.
**CHANGED FILES:** `core.js`
**WHAT CHANGED:** `arcade-3` kimliği ve tüm handling sabitleri **değiştirilmedi** (§1). Çarpışma, sabit 1/60 timestep'in içine (max 6 alt-adım) bağlandı. `reset(p, keepDamage)` imzası genişletildi; yaw itmesi `(1 - angleFactor)` ile ölçeklendi.
**WHY:** Deterministik davranış ve mevcut sürüş hissinin korunması.
**TESTS:** `test-core.cjs` **30 PASS** (28 baseline + 2 yeni), `test-v2.cjs` **15 PASS**.
**RESULT:** ✅ Mevcut sürüş hissi bire bir korundu, hiçbir regresyon yok.
**PERFORMANCE:** Nötr.
**KNOWN ISSUES:** yok.
**NEXT AGENT NOTES:** Ağırlık transferi, lastik tutuşu ve drift state machine PHASE 2.

---

## AGENT 04 — FEEDBACK INFRASTRUCTURE

**TASK:** FB-01 — §7.5 merkezi geri bildirim event sistemi.
**CHANGED FILES:** `feedback.js` (**YENİ**, 187 satır / 5 692 bayt), `build.py`
**WHAT CHANGED:** `EVENTS` (COLLISION_LIGHT/MEDIUM/HEAVY/TOTAL), `SHAKE`, `SCREEN`, `HAPTIC`, `AUDIO_CATEGORIES`, `AUDIO_LAYERS`, `VFX`, `ANNOTATION` tabloları; `profileFor(severity)` tek çağrıda tüm kanalların profilini döndürür; `class Bus` (abone olma, `'*'` wildcard, hata izolasyonu, 48'lik halka log); `class Shake`.
**WHY:** §7.5 tek bir olayın kamera + ses + haptic + ekran + VFX'i aynı anda sürmesini şart koşuyor. Dağınık tetikleyiciler yerine tek kaynak.
**TESTS:** `test-feedback.cjs` **14 PASS** — profil değerleri, abone/çıkar, wildcard, hata izolasyonu, log limiti, shake sönümü, "güçlü vuruş kazanır" kuralı.
**RESULT:** ✅ Canlı koşuda `feedbackLog = [COLLISION_HEAVY, COLLISION, COLLISION_LIGHT, COLLISION]`.
**PERFORMANCE:** Sabit boyutlu halka log, tahsis yok.
**KNOWN ISSUES:** yok.
**NEXT AGENT NOTES:** `ANNOTATION` tablosu (SMASH / BIG HIT / TOTALLED) hazır; near-miss ve drift olayları PHASE 2'de aynı bus'a bağlanmalı.

---

## AGENT 05 — CAMERA

**TASK:** CAM-01 — §7.6 kamera sarsintisi.
**CHANGED FILES:** `systems.js`
**WHAT CHANGED:** `F.Shake` `StableCamera` içine gömüldü; `impact(profile, scale)` API'si; eye/target sarsıntıyla ötelendi; dönüş değerine `shake:{x,y,active}` eklendi; `reduced` bayrağında tamamen baskılanıyor.
**WHY:** §7.6 kademe başına `intensity/duration/frequency/falloff`; §39 kameranın stabil ve tahmin edilebilir kalması.
**TESTS:** `test-feedback.cjs` shake blokları; canlı probe `shakeActive: true` çarpışma sonrası, sonra sönümlü sıfır.
**RESULT:** ✅ Light 0.08/0.08 s → Total 0.55/0.70 s, `k = (1 - t/duration)^falloff` ile yumuşak sönüm.
**PERFORMANCE:** Kare başına 2 `sin()`, tahsis yok.
**KNOWN ISSUES:** BUG-010 (P4) `cam.eye`/`cam.target` hâlâ kare başına dizi tahsis ediyor.
**NEXT AGENT NOTES:** Sinematik TOTAL kamerası (§8.13) henüz basit shake; PHASE 1'de ayrı poz gerekebilir.

---

## AGENT 09 + 12 — RENDERING / VFX

**TASK:** PERF-01, PERF-02, VFX-01, VFX-02 — render yolunda sıfır tahsis + partikül sistemi.
**CHANGED FILES:** `renderer.js` (25 satır / 12 114 bayt → **49 satır / 19 389 bayt**)
**WHAT CHANGED:** 9 sıralı düzenleme (A–I):
- **PERF-01** — 64'lük `MATRICES` `Float32Array(16)` halkası + `scratch()`; `model/perspective/lookAt/mul` artık **out-parametreli**; `lookAt` skaler matematikle `BASIS`'i de doldurur; `IDENTITY` ve paylaşılan `POSE` + `at(x,y,z,yaw)`.
- **PERF-02** — `bindAttributes()` `forEach` closure'ından düz `for`'a; `[0,1,2,3].map(...)` + `reduce(...)` clip hesabı skaler `cx/cy/cw`'ye; `{...p}` ve `{...bot.state}` spread'leri **tamamen kaldırıldı** (census: 0/0); `cameraDebug` yerinde alan alan yazılıyor.
- **VFX-01/02** — `class ParticlePool` (kapasite 384): SoA `Float32Array` (x,y,z,vx,vy,vz,life,max,size,grow,r,g,b) + `Uint8Array kind`, deterministik LCG (seed 20260908), swap-remove, constructor'da **bir kez** ayrılan DYNAMIC_DRAW buffer; `burst()` / `trail()` / `update()` (spark gravity −16, yer sekmesi, drag); `BASIS`'ten billboard; `draw()` **tam olarak 2 `drawArrays`** — spark additive (`SRC_ALPHA, ONE`, sıfır normal ile emissive yolunu kullanır), smoke/dust normal blend.
- `stats{draws, triangles, particles, frame}` sayacı eklendi.
**WHY:** §2 "render döngüsünde gereksiz tahsis yasak", §12 VFX minimumu, §13 draw call bütçesi.
**TESTS:** `node --check` temiz; probe `spawned 49 / dropped 0`; görsel doğrulama `03-collision.png`.
**RESULT:** ✅ Free roam **14 → 14** draw, circuit **33 → 33** draw, heap **10 → 10 MB**. Tepe partikül 42/384.
**PERFORMANCE:** Tek seferlik +82 944 bayt vertex buffer. Partikül pası `alive === 0` iken tamamen atlanır.
**KNOWN ISSUES:** BUG-009 (P4) çarpışma anı +3 draw (bütçe +2; fark nitro alevi). BUG-011 (P4) `flush()` tam dizi yüklüyor — bilinçli tercih.
**DEPENDENCIES:** `feedback.js` VFX tablosu.
**NEXT AGENT NOTES:** Skid mark, egzoz, fren parıltısı ve yağmur aynı havuza `kind` ekleyerek bağlanabilir — yeni draw call gerekmez.

---

## AGENT 11 — AUDIO

**TASK:** AUD-02 — §7.8 çarpışma sesi kategorileri.
**CHANGED FILES:** `app.js`
**WHAT CHANGED:** WebAudio bus'a 6 kategori (`METAL_LIGHT, METAL_HEAVY, GLASS, TIRE, BODY, SCRAPE`); `collision(event)` şiddete göre katman seçer (`AUDIO_LAYERS`), volume ve pitch impact büyüklüğüyle ölçeklenir; `scrape()` sürtme için ayrı sürekli yol; motor sesi hasarla sönümleniyor (§14).
**WHY:** §7.8 one-shot + şiddete bağlı volume/pitch.
**TESTS:** `test-feedback.cjs` katman seçimi; canlı probe `audioShots: 4`.
**RESULT:** ✅ HEAVY çarpmada 4 ayrı ses shot'ı tetiklendi.
**PERFORMANCE:** Osilatörler tek seferlik, one-shot'lar kısa ömürlü.
**KNOWN ISSUES:** Sesler prosedürel sentez — örneklenmiş ses değil. §2 gereği **placeholder değil, kasıtlı tasarım** olarak işaretlenmiştir (CSP `connect-src 'none'`, harici asset yüklenemez).
**NEXT AGENT NOTES:** RPM katmanları (IDLE→HIGH_RPM) PHASE 7.

---

## AGENT 10 — UI / UX + HAPTIC

**TASK:** UI-01, HAP-01 — §7.7 ekran geri bildirimi, §7.9 haptic, §23 debug overlay.
**CHANGED FILES:** `template.html`, `app.js`
**WHAT CHANGED:**
- `#impact` katmanı: `outline` (inset shadow), `flash` (radyal vignette + `saturate(.72)`), `overlay` (vignette + `grayscale(.5) saturate(.55)`). **Hepsi merkezde şeffaf** — §7.7 "görüşü asla tamamen kapatma".
- `prefers-reduced-motion` düzleştirme bloğu.
- `#debug` monospace paneli (§23): FPS, frame ms, speed, nitro, pos, district, surface, race state, damage, hits, recover, draws, tris, particles, last event. `?debug=1` dışında kapalı.
- `haptic()`: 4 profil, `navigator.vibrate` + gamepad vibration yolu, `settings.haptics` ile kapatılabilir.
**WHY:** §7.7 / §7.9 / §23.
**TESTS:** `test-browser.cjs` 15 PASS; görsel QA 6 ekran görüntüsü (§30).
**RESULT:** ✅ Canlı koşu `peakScreenMode: "flash"`; overlay boşta `opacity 0`, `pointer-events: none`.
**PERFORMANCE:** Saf CSS, JS kare işi yok.
**KNOWN ISSUES:** Haptic fiziksel cihazda doğrulanamadı.
**NEXT AGENT NOTES:** §14 anotasyonları (SMASH / BIG HIT) için DOM yeri hazır, tablo `feedback.js`'te.

---

## AGENT 01 — ARCHITECTURE

**TASK:** ARCH-03 — §22 sürümlü save + migration + kurtarma.
**CHANGED FILES:** `core.js`, `build.py`
**WHAT CHANGED:** `SAVE_VERSION = 1 → 2`; `BACKUP_KEY`; `migrate()` v1→v2 (`settings{reducedVfx, shake, haptics}` + `repairs` ekler); `Progress` artık **backup → validate → recover** yapıyor ve `loadError / recovered / migratedFrom` bayraklarını taşıyor; gelecek sürüm reddediliyor; kayıt **asla sessizce silinmiyor**. `build.py` modül listesine `feedback.js` eklendi.
**WHY:** §22.
**TESTS:** `test-save-migration.cjs` **11 PASS** — v1→v2, bozuk JSON kurtarma, gelecek sürüm reddi, backup yazımı, storage yokluğu.
**RESULT:** ✅ probe `wiring.saveVersion: 2`.
**KNOWN ISSUES:** **BUG-006 (P3)** — `app.js` L28 import kontrolü hâlâ `raw?.version !== 1`; oyunun kendi v2 export'unu reddeder. PHASE 1'in ilk maddesi.
**NEXT AGENT NOTES:** §16 data-driven JSON pipeline (`vehicles.json` vb.) henüz başlamadı.

---

## AGENT 13 — PERFORMANCE

**TASK:** §31 regresyon ölçümü.
**CHANGED FILES:** `/data/probe-phase0.cjs` (ölçüm aracı), `qa/perf-baseline.json`
**WHAT CHANGED:** Playwright probe: `frameStats()`, wiring doğrulaması, canlı çarpışma döngüsü, circuit + 3 AI, 5 hızlı offline sweep, 2 mobil viewport, 6 ekran görüntüsü.
**RESULT:**

| Metrik | Baseline | PHASE 0 | Δ |
|---|---|---|---|
| Draw / kare (free roam) | 14 | 14 | 0 |
| Draw / kare (circuit 3 AI) | 33 | 33 | 0 |
| Draw / kare (çarpışma tepe) | — | 18 (idle 15) | +3 |
| Üçgen (free roam) | — | 23 317 | — |
| Heap | 10 MB | 10 MB | 0 |
| Buffer bayt | 2 523 660 | 2 606 604 | +82 944 (tek seferlik) |
| Partikül tepe / kapasite | — | 42 / 384, dropped 0 | — |
| Konsol hatası | 0 | 0 | 0 |

**PERFORMANCE:** Draw call ve heap regresyonu **sıfır**.
**KNOWN ISSUES:** ❌ **FPS DOĞRULANMADI.** Tüm ölçümler SwiftShader yazılım rasterizer'da; `avgMs 133–142` FPS kanıtı **değildir**. §33 gereği 60 FPS / mobil 30 FPS iddiası **yapılmamaktadır**.
**NEXT AGENT NOTES:** Gerçek GPU'lu bir makinede baseline yeniden alınmalı.

---

## AGENT 14 — QA

**TASK:** QA-01 — §24/25/30 test altyapısı.
**CHANGED FILES:** `test-collision.cjs`, `test-feedback.cjs`, `test-save-migration.cjs` (**3 YENİ SÜİT**), `qa/*.json`, `qa/GATE-STATUS.md`, `qa/BUG-LOG.md`, `qa/PLAYTEST-phase0.md`
**WHAT CHANGED:** Hiçbir mevcut test **silinmedi** (§2). 55 → **107 test bloğu**.
**RESULT:**

| Süit | PASS | FAIL |
|---|---|---|
| `test-core.cjs` | 30 | 0 |
| `test-v2.cjs` | 15 | 0 |
| `test-browser.cjs` | 15 | 0 |
| `test-collision.cjs` | 22 | 0 |
| `test-feedback.cjs` | 14 | 0 |
| `test-save-migration.cjs` | 11 | 0 |
| **TOPLAM** | **107** | **0** |

§25 matrisi: **176 senaryo / 111 impact** (`qa/collision-matrix.json`) — §25'in istediği "en az 20 anlamlı senaryo" fazlasıyla aşıldı.
§30 görsel QA: 6 ekran görüntüsü (`shots-phase0/`).
**KNOWN ISSUES:** BUG-008 (P3) probe kapasite okuması. §26 AI matrisi ve §27 gerçek mobil cihaz matrisi henüz kapsanmadı.
**NEXT AGENT NOTES:** §26 AI test matrisi PHASE 4'te zorunlu.

---

## AGENT 16 — RELEASE / INTEGRATION

**TASK:** PHASE 0 entegrasyonu ve paketleme.
**CHANGED FILES:** `build.py`, `kiyi.html`
**WHAT CHANGED:** Modül sırası `core → feedback → systems → models → renderer → app`.
**TESTS:** `node --check` 6/6, `python3 build.py` → 114 372 bayt, tam regresyon 107/0, probe `exit=0`.
**RESULT:** ✅ Tek dosyalı offline build çalışıyor, CSP korundu, harici bağımlılık **yok** (§2).
**KNOWN ISSUES:** §54 Release Candidate **henüz değil** — PHASE 0 bir milestone, sürüm adayı değil.
**NEXT AGENT NOTES:** PHASE 1 öncelik sırası: (1) BUG-006 save import, (2) rakip V2V bağlama, (3) trafik + `VEHICLE_TRAFFIC` yolu, (4) görsel hasar (§8.9), (5) tamir ekonomisi (§8.11).

---

## ÖZET

| Sorumluluk | Durum |
|---|---|
| §7 PHASE 0 hedefi — "çarpışmalar teknik olarak sağlam" | ✅ |
| §1 mevcut sistemleri koruma | ✅ hiçbir özellik kaybedilmedi, hiçbir test silinmedi |
| §33 sahte tamamlama yasağı | ✅ FPS, mobil ve gamepad iddiaları açıkça **doğrulanmamış** işaretlendi |
| §29 P0/P1 | ✅ açık yok (1 P1 bulundu ve kapatıldı) |
| §34 GATE | A/B/E(şartlı)/F geçti, C/D kısmi |
