# MASTER DEVELOPMENT PLAN

Tarih: 2026-09-09. Bu plan hedef kapsamıdır; iş listesi tamamlanmış özellik iddiası değildir. İlk 10 görev P0-01..P1-08: oyuncu etkisi / maliyet önceliği; kritik bağımlılıklar nedeniyle sıra değiştirilmez. Onaylı genel çalışma talebi mevcut; tekrar onay istenmez.

## P0-01 — Kayıt aktarımı ve güvenli backup

TASK ID: P0-01
PHASE: 0
NAME: Kayıt aktarımı ve güvenli backup
DESCRIPTION: v1/v2 import; future sürüm overwrite yok; sağlam backup korunur
OWNER: Architecture
DEPENDENCIES: yok
FILES: core.js app.js test-hardening.cjs
RISK: Yüksek
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: v1/v2 import; future sürüm overwrite yok; sağlam backup korunur; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P0-02 — Yeniden üretilebilir ölçüm

TASK ID: P0-02
PHASE: 0
NAME: Yeniden üretilebilir ölçüm
DESCRIPTION: Tarihsel ve güncel kanıt ayrımı; sky dahil draw sayımı
OWNER: Performance
DEPENDENCIES: P0-01
FILES: qa/probe test-browser.cjs
RISK: Düşük
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: Tarihsel ve güncel kanıt ayrımı; sky dahil draw sayımı; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-01 — Araç bazlı kalıcı hasar

TASK ID: P1-01
PHASE: 1
NAME: Araç bazlı kalıcı hasar
DESCRIPTION: retry/menu/reload/car switch hasarı silmez
OWNER: Collision
DEPENDENCIES: P0-01
FILES: core.js app.js
RISK: Yüksek
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: retry/menu/reload/car switch hasarı silmez; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-02 — Mekanik hasar etkileri

TASK ID: P1-02
PHASE: 1
NAME: Mekanik hasar etkileri
DESCRIPTION: ENGINE güç, BODY drag, SUSPENSION grip, STEERING tepki; temiz araç aynı
OWNER: Physics
DEPENDENCIES: P1-01
FILES: core.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: ENGINE güç, BODY drag, SUSPENSION grip, STEERING tepki; temiz araç aynı; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-03 — Onarım ve kilitlenmeyen ekonomi

TASK ID: P1-03
PHASE: 1
NAME: Onarım ve kilitlenmeyen ekonomi
DESCRIPTION: light auto, medium partial, ağır ücretli; starter için açık sınırlı destek; duplicate ödeme yok
OWNER: Gameplay
DEPENDENCIES: P1-01
FILES: core.js app.js template.html
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: light auto, medium partial, ağır ücretli; starter için açık sınırlı destek; duplicate ödeme yok; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-04 — Çift yönlü dinamik impulse

TASK ID: P1-04
PHASE: 1
NAME: Çift yönlü dinamik impulse
DESCRIPTION: eş hız zararsız; momentum/enerji bounded; yaklaşmayan temasta hasar yok
OWNER: Collision
DEPENDENCIES: P1-02
FILES: core.js test-dynamics.cjs
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: eş hız zararsız; momentum/enerji bounded; yaklaşmayan temasta hasar yok; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-05 — Ortak fizikli rakip entegrasyonu

TASK ID: P1-05
PHASE: 1
NAME: Ortak fizikli rakip entegrasyonu
DESCRIPTION: 3 aktör gerçek fizik, sıralı tur, collision sonrası recovery
OWNER: AI
DEPENDENCIES: P1-04
FILES: dynamics.js app.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 3 aktör gerçek fizik, sıralı tur, collision sonrası recovery; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-06 — Az sayıda havuzlu trafik

TASK ID: P1-06
PHASE: 1
NAME: Az sayıda havuzlu trafik
DESCRIPTION: trafik yarış AI dan ayrı; fizik temas yolu; bounded pool
OWNER: World/AI
DEPENDENCIES: P1-05
FILES: dynamics.js app.js renderer.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: trafik yarış AI dan ayrı; fizik temas yolu; bounded pool; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-07 — Görsel hasar ve kalıcı duman

TASK ID: P1-07
PHASE: 1
NAME: Görsel hasar ve kalıcı duman
DESCRIPTION: topoloji korunur, normals güncellenir; onarım görünümü geri getirir
OWNER: Graphics/VFX
DEPENDENCIES: P1-01
FILES: models.js renderer.js app.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: topoloji korunur, normals güncellenir; onarım görünümü geri getirir; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-08 — Hasar HUD ve efekt ayarları

TASK ID: P1-08
PHASE: 1
NAME: Hasar HUD ve efekt ayarları
DESCRIPTION: touch ve klavye erişimi, reduced VFX, 390px taşma yok
OWNER: UI
DEPENDENCIES: P1-03
FILES: app.js template.html
RISK: Düşük
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: touch ve klavye erişimi, reduced VFX, 390px taşma yok; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: IMPLEMENTED CANDIDATE — otomatik testli; faz A–F kabulü tamamlanmadı. qa/CURRENT-STATUS.md esas alınır

## P1-09 — Golden yarış aday testi

TASK ID: P1-09
PHASE: 1
NAME: Golden yarış aday testi
DESCRIPTION: tek yarış uçtan uca; insan eğlence ve gerçek cihaz kapıları açıkça raporlu
OWNER: QA/Playtester
DEPENDENCIES: P1-01..08
FILES: qa
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: tek yarış uçtan uca; insan eğlence ve gerçek cihaz kapıları açıkça raporlu; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P2-01 — Grip drift slider ve sürüş assist

TASK ID: P2-01
PHASE: 2
NAME: Grip drift slider ve sürüş assist
DESCRIPTION: entry sustain exit ayrı; temiz fizik karşılaştırması; assist offline kaydolur
OWNER: Physics
DEPENDENCIES: P1 gate
FILES: core.js content
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: entry sustain exit ayrı; temiz fizik karşılaştırması; assist offline kaydolur; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P2-02 — Weight transfer ve yüzeyler

TASK ID: P2-02
PHASE: 2
NAME: Weight transfer ve yüzeyler
DESCRIPTION: 9 yüzey katsayısı, görsel pitch/roll, arcade toparlama
OWNER: Physics/Art
DEPENDENCIES: P2-01
FILES: core.js models.js
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 9 yüzey katsayısı, görsel pitch/roll, arcade toparlama; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P2-03 — Burst nitro ve aksiyon ödülü

TASK ID: P2-03
PHASE: 2
NAME: Burst nitro ve aksiyon ödülü
DESCRIPTION: drift/near miss/clean ödülü tekrar sömürülemez; nitro chatter yok
OWNER: Gameplay
DEPENDENCIES: P2-01
FILES: core.js feedback.js app.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: drift/near miss/clean ödülü tekrar sömürülemez; nitro chatter yok; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P3-01 — Dört özgün district ve yollar

TASK ID: P3-01
PHASE: 3
NAME: Dört özgün district ve yollar
DESCRIPTION: 4 oynanabilir ayrı kimlik, yol hiyerarşisi, navigasyon
OWNER: Level Design
DEPENDENCIES: Golden race gate
FILES: content/world renderer.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 4 oynanabilir ayrı kimlik, yol hiyerarşisi, navigasyon; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P3-02 — Landmark ve risk reward kısayollar

TASK ID: P3-02
PHASE: 3
NAME: Landmark ve risk reward kısayollar
DESCRIPTION: her yarış landmark, hatırlanan viraj, karar ve ölçülmüş kısayol
OWNER: Environment
DEPENDENCIES: P3-01
FILES: content/world
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: her yarış landmark, hatırlanan viraj, karar ve ölçülmüş kısayol; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P3-03 — Trafik çeşitleri ve safehouse

TASK ID: P3-03
PHASE: 3
NAME: Trafik çeşitleri ve safehouse
DESCRIPTION: car/van/bus/truck ayrı silhouette; repair/save noktası
OWNER: AI/World
DEPENDENCIES: P3-01 P1-06
FILES: dynamics.js content
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: car/van/bus/truck ayrı silhouette; repair/save noktası; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P3-04 — Gün batımı gece ve yağmur

TASK ID: P3-04
PHASE: 3
NAME: Gün batımı gece ve yağmur
DESCRIPTION: gündüz kalitesi kabulünden sonra; ıslak yol grip/audio/VFX
OWNER: Graphics
DEPENDENCIES: P3-01
FILES: renderer.js content
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: gündüz kalitesi kabulünden sonra; ıslak yol grip/audio/VFX; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P4-01 — AI çizgi apex ve sollama

TASK ID: P4-01
PHASE: 4
NAME: AI çizgi apex ve sollama
DESCRIPTION: 8+ profil davranışla ayırt edilir; fizik dışı catchup yok
OWNER: AI
DEPENDENCIES: P2 P3
FILES: dynamics.js content/races
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 8+ profil davranışla ayırt edilir; fizik dışı catchup yok; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P4-02 — Yarış türleri ve 10 yarış

TASK ID: P4-02
PHASE: 4
NAME: Yarış türleri ve 10 yarış
DESCRIPTION: 7 tür farklı hedef; rota validation; progression ve ghost uyumu
OWNER: Racing/Level
DEPENDENCIES: P4-01
FILES: core.js content/races app.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 7 tür farklı hedef; rota validation; progression ve ghost uyumu; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P4-03 — Ghost aktarımı

TASK ID: P4-03
PHASE: 4
NAME: Ghost aktarımı
DESCRIPTION: offline-first; sürüm/araç/tuning uyumu, bozuk kayıt reddi
OWNER: Architecture
DEPENDENCIES: P4-02
FILES: core.js app.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: offline-first; sürüm/araç/tuning uyumu, bozuk kayıt reddi; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P5-01 — Sekiz özgün araç

TASK ID: P5-01
PHASE: 5
NAME: Sekiz özgün araç
DESCRIPTION: 8 ayrı silhouette ve handling; sadece hız değişimi değil
OWNER: Vehicle
DEPENDENCIES: P2 gate
FILES: content/vehicles models.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 8 ayrı silhouette ve handling; sadece hız değişimi değil; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P5-02 — Parça ve görsel özelleştirme

TASK ID: P5-02
PHASE: 5
NAME: Parça ve görsel özelleştirme
DESCRIPTION: 8 parça familyası, 4 tier; fiyat ve stat testleri
OWNER: Garage
DEPENDENCIES: P5-01
FILES: content/upgrades models.js app.js
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 8 parça familyası, 4 tier; fiyat ve stat testleri; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P6-01 — Ligler REP sponsor ve Heat

TASK ID: P6-01
PHASE: 6
NAME: Ligler REP sponsor ve Heat
DESCRIPTION: oynanabilir lig kilitleri, risk ödülü, spam farming denetimi
OWNER: Career
DEPENDENCIES: P4 P5
FILES: content/events core.js
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: oynanabilir lig kilitleri, risk ödülü, spam farming denetimi; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P6-02 — Yerel günlük haftalık görev

TASK ID: P6-02
PHASE: 6
NAME: Yerel günlük haftalık görev
DESCRIPTION: seed/time boundary, idempotent claim, offline saat kısıtları açık
OWNER: Career
DEPENDENCIES: P6-01
FILES: core.js content/events
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: seed/time boundary, idempotent claim, offline saat kısıtları açık; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P6-03 — Fotoğraf ve temel replay

TASK ID: P6-03
PHASE: 6
NAME: Fotoğraf ve temel replay
DESCRIPTION: transform replay sınırlı bellek, pause/settings uyumu
OWNER: Camera
DEPENDENCIES: P4 gate
FILES: systems.js app.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: transform replay sınırlı bellek, pause/settings uyumu; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P7-01 — Sanat ve yol polish

TASK ID: P7-01
PHASE: 7
NAME: Sanat ve yol polish
DESCRIPTION: assetler navigation/identity amacı taşır; kaynak/lisans manifesti
OWNER: Art
DEPENDENCIES: P3 gate
FILES: models.js renderer.js assets
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: assetler navigation/identity amacı taşır; kaynak/lisans manifesti; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P7-02 — Motor ses katmanları ve müzik

TASK ID: P7-02
PHASE: 7
NAME: Motor ses katmanları ve müzik
DESCRIPTION: RPM/load/damage mix, UI/garage/race geçişi; gerçek asset kaynak kanıtı
OWNER: Audio
DEPENDENCIES: P5 gate
FILES: audio assets
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: RPM/load/damage mix, UI/garage/race geçişi; gerçek asset kaynak kanıtı; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P7-03 — VFX kataloğu

TASK ID: P7-03
PHASE: 7
NAME: VFX kataloğu
DESCRIPTION: 13 efekt bounded pool; reduced motion ve bütçe testleri
OWNER: VFX
DEPENDENCIES: P7-01
FILES: renderer.js feedback.js
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: 13 efekt bounded pool; reduced motion ve bütçe testleri; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P8-01 — Gerçek GPU mobil profiling

TASK ID: P8-01
PHASE: 8
NAME: Gerçek GPU mobil profiling
DESCRIPTION: desktop60/mobile30 hedefi gerçek cihaz ölçümü; frame p95 memory GPU
OWNER: Performance
DEPENDENCIES: P7 gate
FILES: qa
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: desktop60/mobile30 hedefi gerçek cihaz ölçümü; frame p95 memory GPU; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P8-02 — PWA güvenli güncelleme

TASK ID: P8-02
PHASE: 8
NAME: PWA güvenli güncelleme
DESCRIPTION: HTTPS install/offline/update; eski save korunur; tek HTML da kalır
OWNER: Release
DEPENDENCIES: P8-01
FILES: build.py manifest service-worker
RISK: Orta
COMPLEXITY: Orta
ACCEPTANCE CRITERIA: HTTPS install/offline/update; eski save korunur; tek HTML da kalır; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P8-03 — Erişilebilirlik ve giriş matrisi

TASK ID: P8-03
PHASE: 8
NAME: Erişilebilirlik ve giriş matrisi
DESCRIPTION: remap UI scale colorblind volume sensitivity; fiziksel reconnect rumble
OWNER: UI/QA
DEPENDENCIES: P7 gate
FILES: app.js template.html qa
RISK: Orta
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: remap UI scale colorblind volume sensitivity; fiziksel reconnect rumble; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

## P8-04 — Release candidate kapısı

TASK ID: P8-04
PHASE: 8
NAME: Release candidate kapısı
DESCRIPTION: 0 P0/P1, minimum P2; cihaz kanıtı, insan playtest, checksum reproducible build
OWNER: Release
DEPENDENCIES: tüm kapılar
FILES: qa README
RISK: Yüksek
COMPLEXITY: Yüksek
ACCEPTANCE CRITERIA: 0 P0/P1, minimum P2; cihaz kanıtı, insan playtest, checksum reproducible build; mevcut regresyon yeşil; ilgili A–F kapıları
TEST PLAN: Unit + integration + gameplay + regression; görsel değişimde desktop/portrait/landscape screenshot; insan veya donanım gereksinimi ayrıca
PERFORMANCE IMPACT: Ölçülecek; yeni per-frame allocation yasak, actor/particle bütçesi sınırlandırılacak
STATUS: PLANNED — güncel durum qa/CURRENT-STATUS.md ile takip edilir

