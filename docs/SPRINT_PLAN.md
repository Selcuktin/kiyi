# KIYI 2.1 — SPRINT PLAN & MİMARİ KİLİT
**Belge Sürümü:** 1.0.0  
**Tarih:** 2026-09-09  
**Temel Build:** `kiyi-2.1.0-candidate.1` | **Fizik:** `arcade-3` | **Kayıt:** `Save v3`  
**Referans Doğrulama:** 158 PASS / 0 FAIL (176 statik + 32 dinamik çarpışma senaryosu)  
**Orkestrasyon Standartları:** `/agency-agents-orchestrator` & `/agency-reality-checker`  
**Kural:** Bu aşamada kaynak kod (JS/HTML) değiştirilmez; mimari sınırlar, girdi-çıktı sözleşmeleri ve kalite kapıları kilitlenir.

---

## 1. YÖNETİCİ ÖZETİ VE MİMARİ KİLİT İLKELERİ

### 1.1 Mevcut Durum Analizi (Baseline Reality)
`qa/CURRENT-STATUS.md` ve `qa/VALIDATION-SUMMARY.json` ile tescillenen durum:
1. **Tamamlanan Temel:** Phase 0 (ölçüm, veri kurtarma, backup karantinası) ve Phase 1 (çift yönlü dinamik impulse, araç bazlı kalıcı hasar, kondisyon, mekanik hasar katsayıları, 3 aktörlü ortak fizik botlar ve havuzlu trafik temeli) entegre edilmiştir.
2. **Kritik Test Temeli:** 10 ayrı süitte toplam 158 otomatik test yeşildir.
3. **Açık Kalan Kapılar:** Kapı C (Fun - insan eğlence testi), Kapı D (Polished - final ses ve görsel zanaat kabulü) ve Kapı E (Performance - gerçek cihaz/GPU profiling) açık durumdadır.
4. **Reality-Checker İlkesi:** Hiçbir modül veya özellik kanıt olmadan "tamamlandı" (COMPLETE) veya "lüks" sayılamaz. Varsayılan durum her zaman **"NEEDS WORK"** kabul edilir.

### 1.2 Mimari Kilit İlkeleri (Architectural Invariants)
- **Tek Dosya Taşınabilirliği:** Tüm oyun, harici HTTP/CDN/varlık bağımlılığı olmaksızın `build.py` ile tek bir `kiyi.html` dosyasına derlenebilir kalmalıdır.
- **Sıfır Çalışma Anı Tahsisi (Zero Runtime Allocation):** Oyun simülasyon ve render döngüsünde (`Vehicle.step`, `collisions`, `renderer.draw`) per-frame `new Array`, `new Object` veya closure üretimi yasaktır. Havuzlu (pooled) veya TypedArray yapılar zorunludur.
- **Tek Dosya Tek Yazıcı (Single-Writer Discipline):**
  - `core.js`: Fizik, çarpışma matematiği, araç temel mekaniği, save şeması.
  - `dynamics.js`: AI sürücü zekası, trafik aktörleri, spatial broadphase.
  - `models.js`: Araç ve çevre 3D geometrileri, deformasyon ve vertex normal hesaplamaları.
  - `renderer.js`: WebGL çizim döngüsü, shaderlar, kamera ve aydınlatma.
  - `feedback.js`: Ses sentezi, kamera sarsıntısı, haptik profilleri, VFX niyetleri.
  - `app.js`: Ana oyun durumu, UI etkileşimleri, girdi yönetimi ve modül koordinasyonu.
  - `template.html`: DOM yapısı, HUD, stiller.
- **Save v3 Veri Güvenliği:** Gelecek sürüm üzerine yazma koruması (`writeBlocked`), bozuk veri karantinası (`kiyi-save-quarantine`), v1/v2 geriye dönük göç bütünlüğü hiçbir şartta bozulamaz.

---

## 2. FAZ 2–8 GÖREVLERİNİN 5 ANA MODÜLE HARİTALANMASI

`docs/MASTER_DEVELOPMENT_PLAN.md` içindeki 22 bekleyen görev, birbirleriyle olan sıkı fonksiyonel ve veri bağımlılıklarına göre 5 ana modüle ayrılmıştır:

```
+--------------------------------------------------------------------------------------------------+
|                                    KIYI 2.1 MODÜL DAĞILIMI                                       |
+------------------------------------+-------------------------------------------------------------+
| Modül A: Kariyer, Garaj Ekonomisi  | P1-03 (Genişletme), P4-02 (Yarış Türleri), P4-03 (Ghost),   |
|          ve İlerleme Döngüsü       | P6-01 (Ligler/REP/Sponsor), P6-02 (Görevler), P6-03 (Replay)|
+------------------------------------+-------------------------------------------------------------+
| Modül B: Blender MCP Çevre ve      | P3-01 (4 District & Yol Hiyerarşisi), P3-02 (Landmarks),    |
|          Şehir Pipeline'ı          | P7-01 (Sanat & Yol Polish, Dış Varlık Boru Hattı)           |
+------------------------------------+-------------------------------------------------------------+
| Modül C: Araç Kataloğu, Modifiye   | P2-01 (Grip-Drift Slider & Assist), P2-02 (Weight Transfer),|
|          ve Parça Sistemi          | P5-01 (8 Özgün Araç), P5-02 (8 Parça Familyası, 4 Tier)    |
+------------------------------------+-------------------------------------------------------------+
| Modül D: Gelişmiş AI, Trafik ve    | P2-03 (Burst Nitro & Aksiyon Ödülü), P3-03 (Trafik Çeşitleri|
|          Heat (Risk/Ödül) Sistemi  | & Safehouse), P4-01 (AI Yarış Çizgisi & Sollama), Heat      |
+------------------------------------+-------------------------------------------------------------+
| Modül E: Ses, Görsel Efektler ve   | P3-04 (Hava & Gece), P7-02 (Ses Katmanları & Müzik),       |
|          Wasm/WebGL Optimizasyonu  | P7-03 (13 Efektli VFX), P8-01..P8-04 (Opt/PWA/A11y/RC)      |
+------------------------------------+-------------------------------------------------------------+
```

---

## 3. MODÜL DETAYLARI, SÖZLEŞMELER VE BİTTİ TANIMLARI (DoD)

### 3.1 MODÜL A: Kariyer, Garaj Ekonomisi ve İlerleme Döngüsü
- **Kapsamındaki MDP Görevleri:** P1-03 (Gelişmiş), P4-02, P4-03, P6-01, P6-02, P6-03.
- **Birincil Kod Sahipleri:** `core.js` (Progress & Race mantığı), `app.js` (Menü/Kariyer akışı), `template.html` (UI Panelleri).
- **Girdi Bağımlılıkları:**
  - Modül C'den parça listeleri ve araç satın alma/modifiye fiyat sözleşmesi.
  - Modül B'den 10 yarış için rota/district ID ve checkpoint tanımları.
  - Modül D'den Heat riski ve yarış sonuç sıralaması.
- **Çıktı Sözleşmeleri (API & State):**
  - `Progress.data.career`: `{ leagues: { bronze: true, silver: false, ... }, rep: 1250, sponsorId: 'aygaz', activeContracts: [...] }`
  - `Progress.data.daily`: `{ seed: 20260909, claimed: ['daily-drift-500'], expiresAt: 1788912000 }`
  - `Progress.canEnterRace(raceId)`: Kondisyon denetimi (TOTALLED veya ağır hasarlı araçlar lig yarışına giremez; starter desteği açık tutulur).
  - `Progress.recordGhost(raceKey, frames)`: Ghost sıkıştırma ve anti-tamper doğrulama.
- **Save v3 Uyumluluk Garantisi:**
  - Mevcut Save v3 kök yapısı bozulmaz.
  - Yeni kariyer/sponsor/görev alanları `Progress.sanitize()` içine varsayılanlı opsiyonel alan olarak eklenir (`raw.career?.rep || 0`).
  - Eski v1/v2 export dosyaları içeri aktarıldığında bu alanlar sıfırlanmış olarak güvenle yaratılır; v3 dosyaları ileriye dönük hasarsız kalır.
  - `writeBlocked` koruması ve karantina mekanizması aynen korunur.
- **Definition of Done (DoD):**
  - [ ] 10 yarış etkinliği (7 farklı kural türüyle: Sprint, Circuit, Time Attack, Drift Trial, Speed Trap, Elimination, Outrun) kariyer ağacında oynanabilir.
  - [ ] Lig kilitleri, REP seviyesi ve sponsor hedefleri deterministik olarak açılır; hileli/spam farming engellenmiştir.
  - [ ] Günlük ve haftalık görevler yerel deterministik seed ile üretilir; saat manipülasyonuna karşı idempotent claim koruması çalışır.
  - [ ] İflas Koruma Kuralı: Oyuncunun parası sıfırlanıp tüm araçları TOTALLED olsa dahi starter aracı (`kivilcim`) "yol desteği" ile sürüşe dönebilir (ekonomi kilitlenemez).
  - [ ] Replay tamponu maksimum 1.5 MB RAM harcar, ring-buffer ile taşma yapmaz.
  - [ ] `test-save-migration.cjs` ve `test-hardening.cjs` süitleri %100 yeşil kalır.
- **Regresyon Riskleri:**
  - *Deadlock:* Paranın tükenmesi ve onarım yapılamaması sonucu oyunda ilerlenememesi.
  - *Save Parse Exception:* Yeni array alanlarının eski kayıt yüklenirken `undefined` düşüp scripti durdurması.
  - *Yarış Sonu Çifte Ödül:* Retry/menü geçişinde finiş ödülünün birden fazla yazılması (`race.rewarded` bayrağının delinmesi).

---

### 3.2 MODÜL B: Blender MCP Çevre ve Şehir Pipeline'ı
- **Kapsamındaki MDP Görevleri:** P3-01, P3-02, P7-01.
- **Birincil Kod Sahipleri:** `models.js` (Şehir geometrisi ve prop verisi), `core.js` (`groundAt`, `onRoad`, `makeWorld`, `district`), `renderer.js` (Frustum culling, chunk çizimi).
- **Harici Araç Entegrasyonu:** Blender MCP (`mcp_blender_*` sunucusu) aracılığıyla low-poly binaların, yol segmentlerinin, viyadüklerin ve landmark varlıklarının otomatik modellenmesi, doğrulanması ve `models.js` veri formatına dönüştürülmesi.
- **Girdi Bağımlılıkları:**
  - `core.PHYSICS` koordinat sistemi ve araç boyutları (şerit genişliği: 12 birim, araç genişliği: ~2.1 birim).
  - Phase 1'deki 176 statik bina çarpışma matrisi sınırları.
- **Çıktı Sözleşmeleri (API & State):**
  - `core.groundAt(x, z)`: Rampa, tepe ve viyadük yükseklik haritası fonksiyonu.
  - `core.onRoad(x, z)`: Genişletilmiş 4 district yol matrisi boolean denetimi.
  - `models.CITY_CHUNKS`: 4 district için mekansal olarak bölünmüş (spatial-partitioned) statik mesh tamponları (Draw call optimizasyonu için).
  - `core.DISTRICTS`: `['KIZIL_LIMAN', 'BAKIR_HAT', 'CAM_SIRTI', 'TERSANE_KOYU']` ve sınır tanımları.
- **Save v3 Uyumluluk Garantisi:**
  - Şehir koordinatları genişlediğinde `badges` (rozetler) ve `records` (Time Trial ghost kayıtları) koordinat haritasına bağımlıdır.
  - Mevcut 12 rozetin koordinatları değiştirilemez; yeni rozetler eklenirse `badge-v2-X` formatıyla `sanitize()` listesine eklenir.
  - Eski Time Trial rekor anahtarı (`arcade-3|harbor-1|...`) yeni districtler için izole anahtar (`arcade-3|district-2|...`) kullanır.
- **Definition of Done (DoD):**
  - [ ] 4 özgün district (Liman, Sanayi, Tepe/Konut, Tersane) görsel, mimari ve topoğrafik olarak net ayrışır.
  - [ ] Her district'te en az 1 anıtsal landmark ve en az 1 ölçülmüş risk/ödül kestirmesi yer alır.
  - [ ] Blender MCP boru hattından çıkan tüm varlıklar sıfır HTTP isteğiyle inline veri olarak pakete girer; harici doku dosyası gerekmez.
  - [ ] `groundAt(x, z)` süreklidir; araç hiçbir rampa, eğim veya köprüde yerin altına düşmez (clipping = 0).
  - [ ] Sahne başına WebGL draw call sayısı 85'i, toplam sahne poligonu 45.000 üçgeni aşmaz.
  - [ ] 176 statik bina çarpışma senaryosu kırılmadan %100 geçer.
- **Regresyon Riskleri:**
  - *Zemin Delinmesi:* Rampa birleşim yerlerinde aracın asfalta gömülmesi veya zıplama hesap hatasıyla uzaya fırlaması.
  - *Görünmez Duvarlar:* Yeni prop ve binaların OBB kutuları ile görsel modellerinin uyuşmaması.
  - *Draw Call Patlaması:* Frustum culling olmaksızın tüm şehrin aynı anda çizilmesi sonucu mobilde FPS çöküşü.

---

### 3.3 MODÜL C: Araç Kataloğu, Modifiye ve Parça Sistemi
- **Kapsamındaki MDP Görevleri:** P2-01, P2-02, P5-01, P5-02.
- **Birincil Kod Sahipleri:** `core.js` (`CARS`, `Vehicle`, `step`, yüzey sürtünmesi), `models.js` (`SPECS`, `create`, `deform`, `preview`), `app.js` (Garaj arayüzü), `template.html`.
- **Girdi Bağımlılıkları:**
  - Phase 1 `Vehicle.damage` ve `resolvePair` çarpışma sözleşmesi.
  - Modül B'den 9 zemin tipi etiketleri (`onRoad`, `groundTypeAt`).
- **Çıktı Sözleşmeleri (API & State):**
  - `core.CARS`: 8 özgün araç nesnesi (Kıvılcım 86, Akım GT, Yankı R, Fırtına RS, Demir Tır, Poyraz Turbo, Heybet 4x4, Gece R). Her birinde özgün `mass`, `speed`, `accel`, `grip`, `steering`, `shape`, `wheelbase`, `weightDist`.
  - `core.PARTS`: 8 parça ailesi (Engine, Turbo, Transmission, Suspension, Brakes, Tires, Bodykit, Spoiler) × 4 tier.
  - `core.SURFACES`: 9 yüzey tipi (Asphalt, Wet, Cobblestone, Harbor, Dirt, Grass, Metal, Oil, Curb) katsayı matrisi.
  - `models.create(spec, paint, upgrades)`: Modifiye parçalarını dinamik birleştiren araç mesh üreticisi.
  - `models.deform(body, zones)`: 8 araç ve takılan parçalar için vertex deformasyonu.
- **Save v3 Uyumluluk Garantisi:**
  - `Progress.data.owned`: 8 araç ID'sini destekleyecek şekilde `sanitize()` güncellenir (`['kivilcim', ...CARS.map(c=>c.id)]`).
  - `Progress.data.fleet`: Her araç için `fleet[carId]` kondisyon kaydı v3 şemasında zaten nesne olarak mevcuttur; yeni araçlar eklendiğinde doğrudan izole anahtar alır.
  - `Progress.data.upgrades`: Eski `{kivilcim:0, akim:0, yanki:0}` sayısal seviyeleri, migration fonksiyonuyla yeni parça ailelerine (`upgrades[carId].engine = level`) kayıpsız çevrilir.
- **Definition of Done (DoD):**
  - [ ] 8 aracın tamamı birbirinden silhouette, kütle merkezi, hızlanma eğrisi ve dönüş dinamiğiyle radikal biçimde ayırt edilir (yalnızca renk/hız çarpanı farkı kabul edilmez).
  - [ ] Grip-Drift geçiş slider'ı ve sürüş destekleri (ABS/TCS) araç kullanım hissini somut biçimde değiştirir.
  - [ ] Ağırlık aktarımı (Weight transfer) frenlemede öne yığılma (pitch) ve virajda yana yatma (roll) olarak hem görsel mesh'e hem lastik tutuşuna yansır.
  - [ ] 9 yüzey sürtünme katsayısı gerçek zamanlı slip açısı ve fren mesafesi farkı üretir.
  - [ ] `models.deform()` fonksiyonu takılı parçalarla birlikte çöker; NaN vertex veya ters dönmüş normal üretmez.
  - [ ] Garaj 3D önizleme (`previewGL`) 8 aracı ve yükseltmelerini bellek sızıntısı olmadan render eder.
- **Regresyon Riskleri:**
  - *Fizik Bozulması:* `test-core.cjs` ve `test-dynamics.cjs` içerisindeki mevcut 3 aracın ivmelenme, drift ve fren doğrulama testlerinin kırılması.
  - *Kayıt Uyumsuzluğu:* Eski kayıtlardaki upgrade seviyelerinin kaybolması veya yeni araç seçiliyken eski v2 export'una dönüldüğünde çökme.
  - *Deformasyon Taşması:* Aşırı hasarda aracın poligonlarının yırtılıp kamerayı kapatması.

---

### 3.4 MODÜL D: Gelişmiş AI, Trafik ve Heat (Risk/Ödül) Sistemi
- **Kapsamındaki MDP Görevleri:** P2-03, P3-03, P4-01, P6-01 (Heat).
- **Birincil Kod Sahipleri:** `dynamics.js` (`Driver`, `PhysicalRivals`, `Traffic`, `collisions`), `core.js` (`resolvePair`), `feedback.js` (Heat seviyesi ve aksiyon bildirimleri).
- **Girdi Bağımlılıkları:**
  - Modül C'den 8 aracın kütle ve boyut özellikleri.
  - Modül B'den yol ağı, şeritler ve kavşak noktaları.
  - Phase 1'den `core.resolvePair` çift yönlü korunumlu darbe sistemi.
- **Çıktı Sözleşmeleri (API & State):**
  - `dynamics.PhysicalRivals`: 8 rakip aktör havuzu. Her bot için bağımsız zeka profili: `{ apexOffset, brakeBias, aggression, recoverySkill }`.
  - `dynamics.Traffic`: Çeşitlendirilmiş trafik havuzu (Sedan, Minivan, Otobüs, Kamyonet); şerit takip, kavşak yol verme mantığı.
  - `dynamics.collisions(player, rivals, traffic)`: Spatial hash grid (hücresel geniş faz bölüntüsü) ile optimize edilmiş \(\mathcal{O}(N)\) çarpışma matrisi.
  - `core.Heat`: `{ level: 0..5, multiplier: 1.0..3.5, pursuit: false, bustMeter: 0 }`.
- **Save v3 Uyumluluk Garantisi:**
  - Heat seviyesi oturum bazlıdır; save dosyasına yalnızca kariyer istatistikleri olarak yansır (`career.maxHeatLevel`, `career.policeEscapes`).
  - Trafik ve rakip durumları geçicidir (transient); save şemasını kirletmez.
- **Definition of Done (DoD):**
  - [ ] 8 AI rakip, lastik/motor fiziği dışına çıkmadan (kauçuk ip / rubberbanding ve ışınlanma hilesi olmaksızın) apeks alır, sollama yapar ve oyuncuyu bloklar.
  - [ ] Trafik havuzu 4 farklı araç tipini doğru kütle oranlarıyla simüle eder; oyuncu veya rakip çarptığında momentum korunumu tam çalışır.
  - [ ] 14 aktörlü (oyuncu + 8 rakip + 5 trafik) eşzamanlı çarpışma adımı 1.2 ms CPU süresini geçmez; per-frame çöp üretilmez.
  - [ ] Burst nitro ve Heat mekaniği sömürüye (exploit) kapalıdır; duvara bilerek sürtünerek sınırsız ödül kazanılamaz.
  - [ ] 32 dynamic pair çarpışma senaryosu ve bot recovery testleri %100 geçer.
- **Regresyon Riskleri:**
  - *Aktör Sıkışması (Stuck Actors):* Çarpışma sonrası botların duvarda veya birbirine takılıp sonsuz titremesi.
  - *CPU Şişmesi:* 14 aktörün çiftler halinde SAT çarpışma kontrolünün mobil cihazlarda 30 FPS altına düşmesi.
  - *Fizik Patlaması (Tunneling/Ejection):* Kalabalık viraj temaslarında iki aktörün birbirinin içine girip ışık hızında fırlaması.

---

### 3.5 MODÜL E: Ses, Görsel Efektler ve WebAssembly/WebGL Optimizasyonu
- **Kapsamındaki MDP Görevleri:** P3-04, P7-02, P7-03, P8-01, P8-02, P8-03, P8-04.
- **Birincil Kod Sahipleri:** `renderer.js` (Shaderlar, ışık, aydınlatma), `feedback.js` (Web Audio API sentezleyici, ses mikseri, partikül havuzu), `build.py`, `service-worker.js`.
- **Girdi Bağımlılıkları:**
  - Modül C ve D'deki araç durumları, motor RPM, drift slip açısı, çarpışma şiddeti.
  - Modül B'deki hava durumu ve gün zamanı verisi.
- **Çıktı Sözleşmeleri (API & State):**
  - `feedback.AudioMixer`: Web Audio API prosedürel ses motoru. `{ setRPM(val), setLoad(val), playImpact(sev, zone), setRain(amount) }`.
  - `feedback.ParticlePool`: 13 efekt için sabit boyutlu TypedArray havuzu (Float32Array).
  - `renderer.setWeather(mode)`: Gündüz, gün batımı, gece, yağmur aydınlatma uniformları.
  - `PWA`: Çevrimdışı Service Worker, manifest ve güvenli güncelleme lifecycle'ı.
- **Save v3 Uyumluluk Garantisi:**
  - `Progress.data.settings`: Genişletilmiş ayarlar (`musicVol`, `sfxVol`, `weatherEffects`, `colorblindMode`, `keyRemaps`) nesne içinde güvenle saklanır.
  - Bozuk ayar durumunda varsayılana düşme garantisi korunur.
- **Definition of Done (DoD):**
  - [ ] Web Audio API ile sıfır harici ses dosyasıyla gerçek zamanlı RPM/yük/hasar motor sentezi ve lastik sürtünme sesi üretilir; tıklama/patlama (audio click) yapmaz.
  - [ ] 13 VFX türü (kıvılcım, egzoz patlaması, duman, su sıçraması vb.) tek bir 2048 partiküllük TypedArray havuzundan çalışır; bellek tahsisi sıfırdır.
  - [ ] Gece ve yağmurlu hava koşullarında masaüstünde 60 FPS, zayıf mobil/SwiftShader testinde minimum 30 FPS korunur.
  - [ ] PWA çevrimdışı önbellekleme tam çalışır; tek dosya `kiyi.html` taşınabilirliği `build.py` tarafından korunur.
  - [ ] Tam erişilebilirlik matrisi: Klavye yeniden eşleme, dokunmatik ekran ölçekleme, renk körlüğü filtresi ve gamepad rumble doğrulanır.
- **Regresyon Riskleri:**
  - *AudioContext Autoplay Engeli:* Kullanıcı etkileşimi olmadan ses başlatılmaya çalışıldığında tarayıcı hatası fırlatılması.
  - *WebGL Shader Derleme Hatası:* Düşük donanımlı telefonlarda highp hassasiyeti veya karmaşık uniform dizileri yüzünden ekranın siyah kalması.
  - *PWA Eski Dosya Kilidi:* Service worker'ın yeni `kiyi.html` sürümünü bayat önbellekten servis edip güncellemeyi engellemesi.

---

## 4. BAĞIMLILIK ÇİZGESİ (DEPENDENCY DAG) VE SPRINT SIRALAMASI

```
+-----------------------------------------------------------------------------+
|                               SÜREÇ SIRALAMASI                              |
+-----------------------------------------------------------------------------+
|                                                                             |
|  [ MEVCUT TEMEL ] --> kiyi-2.1.0-candidate.1 (158 Test, Save v3, arcade-3)  |
|                                     |                                       |
|                  +------------------+------------------+                    |
|                  |                                     |                    |
|                  v                                     v                    |
|          [ SPRINT 1: MODÜL B ]                 [ SPRINT 1: MODÜL C ]        |
|          Blender MCP Şehir/Çevre              Araç Kataloğu & Parçalar     |
|                  |                                     |                    |
|                  +------------------+------------------+                    |
|                                     |                                       |
|                                     v                                       |
|                            [ SPRINT 2: MODÜL D ]                            |
|                            Gelişmiş AI, Trafik                              |
|                            ve Heat Sistemi                                  |
|                                     |                                       |
|                  +------------------+------------------+                    |
|                  |                                     |                    |
|                  v                                     v                    |
|          [ SPRINT 3: MODÜL A ]                 [ SPRINT 3: MODÜL E ]        |
|          Kariyer, Garaj Ekonomisi              Ses, VFX, WebGL/Wasm         |
|          ve İlerleme Döngüsü                   ve PWA Optimizasyonu         |
|                  |                                     |                    |
|                  +------------------+------------------+                    |
|                                     |                                       |
|                                     v                                       |
|                     [ SPRINT 4: RELEASE ENTEGRASYONU ]                      |
|                     158+ Test Regresyon, Kapı A-F Onayı,                    |
|                     Gerçek Cihaz Kanıtı & Golden Build                      |
|                                                                             |
+-----------------------------------------------------------------------------+
```

### 4.1 Sprint Sıralaması Gerekçelendirmesi
1. **Sprint 1 (Paralel Temeller - Modül B & C):**
   - AI ve kariyer sistemleri, üzerinde koşacakları haritayı (Modül B) ve sürecekleri araçları (Modül C) bilmeden geliştirilemez.
   - Modül B dünya ızgarasını (`groundAt`, `onRoad`) ve görsel districtleri üretir.
   - Modül C 8 aracı, kütle matrisini ve parça yükseltmelerini sabitler.
2. **Sprint 2 (Dinamik Aktörler - Modül D):**
   - Modül B ve C tamamlandığında, AI ve trafik araçları gerçek haritada gerçek araç fizik parametreleriyle koşturulur.
   - Heat sistemi ve burst nitro bu aşamada simülasyona bağlanır.
3. **Sprint 3 (Meta Döngü ve Duyusal Katman - Modül A & E):**
   - Modül A tüm yarışları, ekonomiyi, sponsorları ve ligleri bu hazır mekanikler üzerine kurar.
   - Modül E ses katmanlarını, VFX havuzunu, gece/yağmur atmosferini ve performans optimizasyonlarını ekler.
4. **Sprint 4 (Nihai Doğrulama ve Sürüm Kapısı):**
   - Reality-checker eşliğinde tüm A–F kapıları test edilir. 158 temel test + yeni modül testleri çalıştırılır.

---

## 5. DOĞRULAMA VE KALİTE KAPILARI (GATES A–F)

Her modül ve sprint tesliminde aşağıdaki 6 kapı kontrolü zorunludur. Tek bir kapı dahi başarısız olursa aşama ilerletilemez:

| Kapı | Adı | Kriter ve Kanıt Gereksinimi | Reddedilme (Fail) Şartı |
|---|---|---|---|
| **Kapı A** | **Functional** | İlgili modülün tüm API ve kullanıcı akışları eksiksiz çalışmalıdır. | Eksik UI butonu, tamamlanmamış menü, sahte fonksiyon. |
| **Kapı B** | **Stable** | 158 mevcut test + yeni modül testleri 0 hata ile geçmelidir. | Tek bir testin fail etmesi veya regresyon atlaması. |
| **Kapı C** | **Fun** | İnsan oyun testi (playtest); drift hissiyatı, risk/ödül dengesi ve eğlence onaylanmalıdır. | Sıkıcı sürüş, adil olmayan AI, tekrarlı ve anlamsız grind. |
| **Kapı D** | **Polished** | 390px mobil görünümde taşma yok, tipografi tutarlı, HUD net, görsel glitch sıfır. | Metin taşması, ters dönmüş normal, hizasız buton. |
| **Kapı E** | **Performance** | Masaüstü 60 FPS / Mobil 30 FPS, sıfır çalışma anı bellek tahsisi (0 allocation). | GC takılması, bellek sızıntısı, draw call > 85. |
| **Kapı F** | **Integrated** | `build.py` ile tek dosya `kiyi.html` sorunsuz derlenmeli, offline çalışmalıdır. | Dış CDN bağımlılığı, bozuk script sırası, çalışmayan HTML. |

---

## 6. REALITY-CHECKER UYGULAMA PROTOKOLÜ

Agency Reality-Checker direktifleri gereğince:
1. **Fanteziye Sıfır Tolerans:** "Lüks", "kusursuz", "AAA seviyesinde", "sıfır hata" gibi temelsiz iddialar otomatik ret sebebidir.
2. **Kanıt Zorunluluğu:** Her iddia Playwright ekran görüntüleri (`qa/*.png`), test logları (`qa/*.log`) ve JSON sonuçları (`qa/*-results.json`) ile desteklenmelidir.
3. **Varsayılan Durum:** Her teslim aksi ezici kanıtlarla kanıtlanana kadar **"NEEDS WORK"** olarak etiketlenecektir.
4. **Donanım Çeşitliliği:** Yalnızca tek bir geliştirici makinesinde değil; Chromium, WebGL software renderer (SwiftShader) ve mobil dokunmatik emülasyonunda doğrulama şarttır.

---
**Onaylayan:** KIYI Lead Architect & Reality Checker  
**Durum:** MİMARİ KİLİTLENDİ (LOCKED) — Kodlama Fazı Öncesi Sözleşme Hazır.
