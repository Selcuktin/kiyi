# KIYI — PHASE 0 BUG LOG (§29)

Öncelik ölçeği: `P0 = OYUN AÇILMIYOR · P1 = ÇEKİRDEK GAMEPLAY BOZUK · P2 = BÜYÜK ÖZELLİK BOZUK · P3 = KÜÇÜK BUG · P4 = POLISH`

Açık P0: **0** · Açık P1: **0** · Açık P2: **0** · Açık P3: **3** · Açık P4: **3**

---

## KAPATILAN

### BUG-001 — P1 — Renderer PHASE 0 yaması hiç uygulanmamıştı (entegrasyon kırılması)

**Durum:** KAPALI · **Bulan:** AGENT 13 PERFORMANCE (probe koşusu) · **Düzelten:** AGENT 09 GRAPHICS

**Belirti** — `/data/probe-phase0.cjs` ilk koşu çöktü, `exit=1`:
```
TypeError: Cannot read properties of undefined (reading 'draws')
    at Object.snapshot (file:///data/kiyi/kiyi-02/kiyi.html?test=1&debug=1:446:819)
```
ardından `Error: Cannot find module '/data/probe-phase0.json'`.

**Kök neden** — `app.js` içindeki `__KIYI_TEST__.snapshot()` `renderer.stats.draws` ve `renderer.particles.count/spawned/dropped` okuyordu, ancak `renderer.js` PERF-01 / PERF-02 / VFX-01 / VFX-02 düzenlemelerini **hiç almamıştı**. Oturum belleği "uygulandı" diyordu; dosya bunu doğrulamıyordu. Tek bir modül entegre edilmeden diğerleri onun API'sine yazmıştı — §5 dosya sahipliği kuralının tam olarak önlemeyi amaçladığı durum.

**Çözüm** — Düzenlemeden önce `sed -n` ile ilgili tüm satırlar birebir döküldü, sonra tek bir `editFile` çağrısında 9 sıralı düzenleme uygulandı (A–I), her biri `replacements: 1` döndü.

**Kanıt (marker census, `grep -c -F`)** — `renderer.js` 25 satır / 12 114 bayt → **49 satır / 19 389 bayt**:
```
ParticlePool=2  this.stats=3  MATRICES=2  bindAttributes=3  this.spin=2
this.spawned=3  this.dropped=3  get count=1  this.cameraDebug=2
this.particles=2  IDENTITY=3  BASIS=3
{...p,=0        {...bot.state=0
```
Ardından `node --check` 6/6 temiz, `python3 build.py` → 114 372 bayt, regresyon 107 PASS / 0 FAIL, probe `exit=0`.

**Alınan ders (kalıcı kural)** — Bir düzenlemenin "uygulandığı" varsayılamaz. Üzerine inşa etmeden önce **her zaman `grep -c -F` marker sayımı ile doğrula.**

---

### BUG-002 — P1 — Sürekli duvar teması aracı binanın etrafında döndürüyordu

**Durum:** KAPALI · **Bulan:** `test-core.cjs` regresyonu · **Düzelten:** AGENT 03 COLLISION

**Belirti:**
```
FAIL Collision and world boundaries The expression evaluated to a falsy value:
  assert.ok(v.s.z>=136.2)
```

**Kök neden** — Her fizik karesinde yeniden çarpışma olayı üretiliyor, her olay yaw itmesi uyguluyordu. 83–84 kare boyunca biriken yaw aracı duvar boyunca döndürüyordu.

**Çözüm** — `contact()` içine `slide()` geçidi: `approach <= MIN_APPROACH (.05)` veya `contactCooldown > 0` (.14 s) ise olay üretilmez; yüzeye giren bileşen iptal edilir, hız teğetsel büyüklüğe klemplenir, `scrape` artırılır, `null` döner. Ayrıca yaw deltası `(1 - angleFactor)` ile ölçeklendi — dik çarpma artık neredeyse hiç yaw üretmiyor.

**Kanıt** — Impact kareleri **83–84 → 2–5**; `test-core.cjs` 30/30 PASS.

---

### BUG-003 — P3 — `this.spin` kullanıldığı yerden sonra ilkleniyordu

**Durum:** KAPALI · Renderer yaması sırasında kendi kendine yakalandı. `this.spin`, `this.baseM`, `this.projM`, `this.viewM`, `this.vpM`, `this.cameraDebug`, `this.stats`, `this.particles` artık hepsi constructor kuyruğunda, kullanımdan önce ilkleniyor. **Kural:** `this.X` getiren bir düzenleme, X'i aynı düzenleme grubunda ilklendirmelidir.

---

### BUG-004 / BUG-005 — P3 — İki test beklentisi yanlıştı, kod doĝruydu

**Durum:** KAPALI (testler düzeltildi, kod değişmedi — §2 "test silme" yasağına uyuldu)

1. **Scrape beklentisi** — Saf dik duvar tutuşunda teğetsel hız sıfırdır, dolayısıyla `scrape = 0` **doğrudur**. Test ikiye bölündü: dik tutuş (`extra <= 10`) + sığ sürtme testi.
2. **§25 matris hücresi** — `20 km/h @ 45° / VEHICLE_TRAFFIC` olay üretmedi. Etkin değer `5.556 × 0.7071 × 0.7071 × 0.6 = 1.667 < 2` (LIGHT eşiği) — `null` + `scrape 0.179` **doĝru davranış**. Test beklentisi `C.classify()` ile türetilecek şekilde yeniden yazıldı.

---

## AÇIK

### BUG-006 — P3 — Save import kontrolü hâlâ v1'e sabitli
**Dosya:** `app.js` L28 · **Sahip:** AGENT 01 ARCHITECTURE

İçe aktarma yolu `raw?.version !== 1` testini yapıyor; artık `SAVE_VERSION = 2` olduğu için **oyunun kendi ürettiği v2 export'ları reddedilir.** `Progress.migrate()` yolu doĝru (v1→v2 test edilmiş), sadece import kapısı dar. Kullanıcı verisi kaybolmuyor (kayıt reddediliyor, silinmiyor) — bu yüzden P2 değil P3. **PHASE 1'in ilk maddesi.**

### BUG-007 — P3 — Düşük hızda tekrarlı çarpmalar hızlı birikiyor
**Sahip:** AGENT 03 COLLISION

Offline sweep: 10 m/s (≈36 km/h) girişte 5 tekrarlı temas toplam 55.8 hasar → MEDIUM. §8.5 "düşük hızda duvar sürtmesi aracı anında hurdaya çevirmemeli" kuralı teknik olarak ihlal edilmiyor (TOTALLED değil), ancak birikim hızı agresif. PHASE 1'de zaman pencereli hasar sönümlemesi ile ayarlanacak.

### BUG-008 — P3 — Probe `particleCapacity` okuyamıyor
**Sahip:** AGENT 14 QA

`wiring.particleCapacity` ölçümde `null` döndü. Kapasite gerçekte 384 (kaynakta sabit, `dropped 0` ile dolaylı doğrulanmış). Probe'un okuma yolu düzeltilecek — ölçüm aracı hatası, oyun hatası değil.

### BUG-009 — P4 — Çarpışma anı draw bütçesi 1 aşıyor
Ölçüm: idle 15 → tepe 18 (+3). Bütçe +2 idi. Fazladan çizim, çarpışma anında aktif olan nitro alevi — partikül sistemi kendi başına tam olarak 2 `drawArrays` yapıyor ve `alive === 0` iken tamamen atlanıyor. Kabul edilebilir; bütçe belgesi PHASE 1'de düzeltilecek.

### BUG-010 — P4 — `systems.js` kare başına hafif tahsis
`cam.eye` / `cam.target` dizileri ve `interpolate()` / `Rivals.step()` / `app.tick()` içindeki nesne spread'leri kare başına tahsis üretmeye devam ediyor. Render yolu temizlendi, gameplay yolu PHASE 2'ye bırakıldı.

### BUG-011 — P4 — `ParticlePool.flush()` tam diziyi yüklüyor
Her flush'ta 82 944 baytlık vertex dizisinin tamamı `bufferSubData` ile gönderiliyor. **Bilinçli tercih:** `subarray()` kare başına yeni bir view nesnesi tahsis ederdi. `alive === 0` iken flush tamamen atlanıyor.

---

## ÖLÇÜLMEMİŞ RİSKLER (bug değil, kapsam dışı)

- **GPU performansı** — tüm ölçümler SwiftShader yazılım rasterizer'da. Gerçek GPU davranışı bilinmiyor.
- **Mobil cihaz** — sadece 412×915 ve 915×412 viewport ekran görüntüsü alındı. Gerçek dokunmatik cihazda test **yapılmadı**.
- **Gamepad** — sadece mock standard device ile test edildi. Fiziksel kol **yok**.
- **Windows / Safari / Firefox** — test edilmedi.
