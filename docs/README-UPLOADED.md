# KIYI 02 — Şehir Ligi

## Hemen oyna
ZIP’i çıkar, `kiyi.html` dosyasını Chrome / Edge ile aç. `OYNA-WINDOWS.cmd` aynı dosyayı açan Windows kısayoludur, kurulum yapmaz. Ayrı indirilen `kiyi-02.html` aynı oyunun tek dosyalık halidir. İnternet, hesap, Blender, Node veya Python oynamak için gerekmez. WebGL gerekir.

## Öncelikli düzeltme: nitro sonrası kamera ve bulanık araç
- Nitroya bağlı kamera zoomu kaldırıldı. Görüş açısı sabit; shake, motion-blur veya iz bırakan efekt yok.
- Kamera ve araç aynı ara kare konumundan hesaplanır; sabit fizik adımları arasındaki görüntü yumuşatılır. Dünya konumunu gecikerek takip eden eski kamera kaldırıldı.
- Boşalan nitronun tek karelik dolumlarla tekrar tekrar açılıp kapanması engellendi. Yeniden kullanmak için **en az %20 dolmasını bekle, nitroyu bırak ve tekrar bas**. Ekran bu durumu gösterir.
- Nitro çıkışında hız normal sınıra aniden düşmez, kademeli azalır.
- Düşük grafik ayarındaki %80 çözünürlükten büyütme kaldırıldı. Profiller en az 1 CSS piksel ölçeğinde çizer.
- Kişisel hayalet kendi aracına 3,5 m’den yakınken saydam ikinci gövde olarak üzerine çizilmez.

## Yeni araç modelleri
**KIVILCIM 86:** retro coupé; açılır far biçimi, bölümlü stoplar, kıvrımlı/fasetli gövde.
**AKIM GT:** daha uzun/alçak spor gövde; siyah tavan, LED biçimli ışıklar, büyük kanat ve difüzör.
**YANKI R:** yüksek rally hatch; açık tavan, ek ön farlar, kaput hava girişi, çamurluk detayları.
Yeni jantlar, lastikler, aynalar ve egzozlar. Tekerlekler döner, ön tekerlekler yönlenir; frenle stoplar aydınlanır. Garaj modellerini sürükleyerek çevirebilirsin. Önizlemeler gerçek 3B derinlik testi kullanır. Modeller özgün ve düzenlenebilir low-poly geometrilerdir; başka oyun/marka varlığı kullanılmadı.

## Yarış ve ilerleme
Tur yarışında **3 AI rakip**: MARTI, AKINTI, FENER. Virajlara yaklaşınca yavaşlar, sıralı kapılardan geçer ve seçilen 2–4 turu tamamlarlar. Canlı sıralama ve minimap işaretleri vardır. Bunlar temassız, rota takip eden basit AI’dır; fiziksel çarpışmalı gelişmiş yarış AI’sı veya şehir trafiği değildir. Oyuncuya göre ışınlanma/lastik-bant hilesi yoktur.

Tur yarışı taban ödülü 400 kredi; podyum bonusu 1. için 200, 2. için 100, 3. için 50. Ana menüdeki **HEDEFLER** bölümünde tek seferlik ödüller:
- Bir yarışı bitir: 100 kredi.
- 5 farklı rozet bul: 150 kredi.
- Tur yarışında ilk 3’e gir: 200 kredi.
- Temiz bir kişisel hayalet turu kaydet: 150 kredi.
Tamamlanan hedefin ÖDÜLÜ AL düğmesine bas. Aynı hedef yeniden ödeme yapmaz.

Dört mod korunur: serbest gezinti, 9 kapılı checkpoint sprint, AI’lı tur yarışı, kişisel hayaletli zamana karşı. Sprint 35 sn ile başlar, her kapı +7 sn, finiş 250 kredi. Zamana karşı temiz finiş 180 kredi, yeni rekor +70. 12 rozetin her biri bir kez 40 kredi verir. Kapıları sırayla ve doğru yönde geç. Dar virajlara girmeden yavaşla; nitroyu düzlük çıkışlarında kullan.

## Kontroller
W / ↑ gaz. S / ↓ fren, durduktan sonra basılı tutarak geri. A–D / ←–→ direksiyon. Space el freni. Shift nitro. P / Escape duraklat. R son güvenli noktaya dön. Ekrandaki dokunmatik düğmeler aynı işlemleri yapar.
Standart gamepad: RT gaz, LT fren/geri, sol çubuk direksiyon, A el freni, B nitro, Start duraklat, Back yola dön. Menüde D-pad mod seçer, A başlatır, Y garajı açar, B geri döner. Diğer menüler fare/dokunmatikle kullanılır.
Yola dönüş sprintte 3 sn götürür; turda süreye 3 sn ekler; zamana karşı turunu rekor/ödül için geçersiz kılar. Serbest gezintide cezasızdır. Odak kaybında oyun duraklar ve girişler temizlenir. Mobil garaj gerektiğinde dikey kaydırılır.

## Kayıt
Eski `kiyi-save-v1` kaydına erişilebildiğinde kredi, araçlar, boya, geliştirmeler ve rozetler korunur. Yeni fizik `arcade-3` olduğu için eski hayaletler atılır; yeni karşılaştırmalar aynı fizik/araç/motor kategorisindedir.
Kayıt tarayıcıya ve dosya kökenine bağlıdır. Dosyayı veya tarayıcıyı değiştirince eski kayda erişim garanti değildir. HEDEFLER bölümündeki **KAYDI DIŞA AKTAR / KAYDI İÇE AKTAR** ile JSON yedeğini elle taşı. İçe aktarma mevcut kaydı değiştirmeden onay ister. Bulut eşitlemesi yoktur. Depolama engelliyse geçici oturum uyarısı vardır.

## Kaynaklar ve testler
`core.js`: fizik, kapılar, kayıt, ekonomi. `systems.js`: sabit kamera, enterpolasyon, AI, hedefler. `models.js`: özgün gövdeler/jantlar ve 3B garaj önizlemeleri. `renderer.js`: WebGL şehir/araç çizimi. `app.js`: giriş, ses, HUD, menüler. `template.html`: Türkçe responsive arayüz. Yeniden derleme: `python build.py`.
`node test-core.cjs` ve `node test-v2.cjs` fizik, nitro, ödüller, kayıt ve 2/3/4 turluk AI simülasyonlarını sınar. `node test-browser.cjs` Playwright/Chromium gerektirir; gerçek klavye/dokunmatik, menü, kayıt, hata durumları ve kontrollü konum kesitleriyle finiş akışını sınar. Gamepad testi taklit standart cihazdır. Bu test bağımlılıkları oynamak için gerekmez. `?test=1` olmadan test yardımcıları açılmaz.

Geliştirme sırasında ayrıca gerçek klavye ile tam nitro tüketimi, sabit kamera ekran koordinatları, önizleme sürükleme, hedef talebi ve JSON kayıt aktarma kontrol edildi. Masaüstü ve 390 px mobil ekranlar gözle incelendi. Test ortamı Linux Chromium/SwiftShader; fiziksel Windows, telefon, gamepad ve Safari test edildiği iddia edilmez. Fiziksel ekranın tepki süresi/sürücü sorunları için evrensel bulanıklık garantisi yoktur.

Tek oyunculu bağımsız web oyunudur; APK/iOS uygulaması veya AAA oyun değildir. Telemetri, reklam, gerçek para, hesap veya dış sunucu isteği yoktur. Canlı Blender MCP bağlantısı bu çalışma için gerekmez ve kurulduğu iddia edilmez. MIT lisansı LICENSE dosyasında ve HTML’de bulunur.
