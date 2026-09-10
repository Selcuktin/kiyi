# KIYI 02 — 2.1 Entegrasyon Adayı

**Bu paket bütün fazların tamamlandığı ticari sürüm değildir.** Mevcut Phase 0 temeli üzerine çarpışma, kalıcı hasar, onarım ve ortak fizikli aktör entegrasyonu eklenmiştir. Golden Build / production-ready / mobile-ready / 60 FPS kabulü verilmemiştir.

## Oyna

ZIP’i çıkart ve `kiyi.html` dosyasını güncel Chrome veya Edge ile aç. İnternet, hesap, npm, Python veya dış asset gerekmez. `OYNA-WINDOWS.cmd` mevcut Windows kısayoludur; fiziksel Windows cihazında sınanmadı.

**Önce eski oyundan kaydını dışa aktar.** Yeni dosyanın kökeni değişebildiği için tarayıcı eski dosyanın kaydını otomatik görmeyebilir. Yeni oyunda HEDEFLER → KAYDI İÇE AKTAR yolunu kullan. v1/v2 kayıtlar v3'e göç eder; yeni sürüm daha ileri sürüm kayıtlarının üzerine yazmayı reddeder. v3 kaydını eski oyun sürümüne geri aktarma.

## Bu adayda değişenler

- v1-only import hatası giderildi; gerçek dosya indirme/yeniden import yolu sınanır.
- Kayıt şeması v3: araç bazlı kondisyon; yeniden başlatma, menü, araç değiştirme ve normal yeniden yükleme hasarı silmez.
- Bozuk canlı kayıt sağlam yedeğin üzerine kopyalanmaz. Bozuk veri karantinaya alınır. Depolama dolarsa işlem başarısızlığı açıkça kalıcı kayıt durumuna yansır.
- Motor, süspansiyon, direksiyon ve gövde hasarı sınırlı sürüş katsayılarıyla gerçekten etkilidir. Hasarsız arcade-3 sürüş temeli korunur.
- Yönlü kutu temasından çift yönlü kütle ağırlıklı impulse; yaklaşmayan/eş hızlı temas zarar üretmez. Oyuncu, rakip ve trafik aynı simülasyon adımında çözülür.
- Üç rakip ortak `Vehicle` fiziğine giriş üretir; pozisyonları rota üzerine atanmıyor. Eski rota AI’sı regresyon referansı olarak kaynakta durur.
- Ayrı, üç aktörlü sabit trafik havuzu. Mevcut araç geometrileri yeniden kullanılır; yeni kamyon/otobüs varlıkları üretildiği iddia edilmez. Traffic trial modunda kapalıdır.
- Lokal gövde deformasyonu, güncellenen normal, arka hasarda fren ışığı devre dışı, ağır hasarda havuzlu motor dumanı.
- Hasar HUD'u, ücretli tam onarım, hafif hasara finişte ücretsiz bakım, orta hasara finişte kısmi bakım.
- Parasız başlangıç aracına açıkça etiketli **kısmi yol desteği**: orta hasarda sürülebilir hale getirir; para vermez ve tam onarım değildir.
- TOTALLED motor gücü kalıcı kesilir; kısa süre sonra ödülsüz sonuç açılır. Garaja gitme / başka araç seçme yolu var.
- Garajda efekt azaltma, titreşim ve kamera sarsıntısı ayarları.
- Pause partikül/kamera zamanını dondurur. Çizim sayacı gökyüzü çağrısını da içerir.

## Korunanlar

Üç özgün araç ve modelleri; WebGL renderer; serbest gezinti, sprint, circuit, trial; mini harita, rozet, motor geliştirme, boya, hedef ödülleri, kişisel ghost, kayıt aktarımı, klavye, touch ve gamepad yolu. Hasarlı veya yola dönme kullanılan trial rekor/ödül üretmez. Temiz trial mevcut ghost kategorisiyle çalışır.

## Kontroller

W/↑ gaz · S/↓ fren/geri · A/D veya ←/→ direksiyon · Space el freni · Shift nitro · R güvenli noktaya dön · P/Escape pause. Touch kontrolleri ekranda. Fiziksel gamepad ve titreşim kabulü ayrıca yapılmalı.

## Tekrar derle ve test et

```sh
python3 build.py
node test-core.cjs
node test-v2.cjs
node test-collision.cjs
node test-feedback.cjs
node test-save-migration.cjs
node test-hardening.cjs
node test-dynamics.cjs
node test-browser.cjs
node test-release-browser.cjs
node probe-performance.cjs
```

Tarayıcı testleri Playwright ve Chromium ister; oynamak için gerekmez. `CHROMIUM_PATH` ile Chromium yolunu değiştirebilirsin. Performance probe isteğe bağlı `KIYI_BASELINE=/path/to/old/kiyi.html` alır. `?test=1` olmadan QA konum/hasar yardımcıları açılmaz. `?debug=1` sayaçları gösterir.

## Belgeler

- `docs/MASTER_DEVELOPMENT_PLAN.md`: Faz 0–8 görevleri, sahipler, bağımlılıklar, kabul ve test planı.
- `docs/*_AUDIT.md`: 11 başlangıç auditi, kod değişikliklerinden önce yazıldı.
- `docs/CHANGE_PLAN.md`: risk ve entegrasyon kararı.
- `qa/CURRENT-STATUS.md`: bu teslimin gerçek kapsamı ve açık kapılar.
- `qa/AGENT-REPORT.md`: istenen rapor formatı.
- `qa/VALIDATION-SUMMARY.json`: çalıştırılan testlerin hesaplanmış toplamı.
- `qa/performance-current.json`: ham probe verisi; `qa/PERFORMANCE-CURRENT.md`: yöntem ve sınırlamalar.
- `qa/baseline-import/`: arşivdeki tarihsel raporlar; bugünkü başarı kanıtı olarak kullanılmaz.
- `CHANGES.patch`: korunmuş temele göre metin diff'i.

## Bilinen sınırlar — kapatılmadı

Yeni 8+ araç, 4+ district, 10+ yarış, 7 tür, 8+ AI kişiliği, kapsamlı kariyer/Heat/sponsor, burst nitro, drift-state sistemi, hava/gece, müzik assetleri, replay/photo ve PWA henüz tamamlanmadı. Traffic basit bir mevcut halka takipçisidir, şehir ölçeğinde trafik simülasyonu değildir. AI tam sollama/bloklama/racing-line sistemi değildir. Çarpışma/hasar ekonomi tuning'i insan oyun testi ister.

Gerçek GPU, düşük sınıf telefon, gerçek gamepad, Safari/Firefox ve uzun insan oyun testi yapılmadı. Bu eksikleri küçük API/enum listeleriyle tamamlanmış gibi göstermiyoruz. Bütün A–F kapıları geçmediğinden hiçbir yeni faz COMPLETE sayılmaz. Bir sonraki genişletme adımı Golden Race adayının insan oyun testi ve ölçüm kapılarına bağlıdır.
