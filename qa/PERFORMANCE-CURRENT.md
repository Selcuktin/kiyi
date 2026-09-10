# Performans — güncel yeniden ölçüm

1280x800 low quality. 90 render callbacks with actual WebGL draws per scenario (polling RAF callbacks excluded). Chrome SwiftShader software graphics. JS callback duration includes synchronous driver work; not separate GPU time. No device FPS certification.

Ham veri: performance-current.json. Her satır WebGL çizimi yapan bir render callback. 2 build × 2 mod × 90 = 360 kare. İlk ölçümdeki RAF polling örnekleri nihai veride yoktur. Görsel ölçümler idle sürüş pozisyonunda; GPU stres/aktif particle bütçesi kabulü değildir.

| Build | Mod | Draw min / medyan / max | JS callback p50 / p95 ms | RAF aralığı p50 / p95 ms | Heap min / max MB |
|---|---|---|---|---|---|
| baseline | free | 14 / 14 / 14 | 0.5 / 2.055 | 149.9 / 310.06 | 4.14 / 6.44 |
| baseline | circuit | 33 / 33 / 33 | 0.6 / 1.62 | 150.0 / 300.0 | 3.35 / 5.04 |
| candidate | free | 20 / 20 / 26 | 0.65 / 2.275 | 150.0 / 283.3 | 3.75 / 17.60 |
| candidate | circuit | 39 / 39 / 45 | 0.7 / 2.355 | 150.0 / 300.0 | 3.57 / 4.93 |

## Yorum ve sınırlar

- Gerçek WebGL çağrıları sayıldı. Eski renderer.stats gökyüzünü saymıyordu; sayaç düzeltmesindeki +1 gerçek maliyet artışı değildir. Gerçek maliyet artışı görünen trafik araçlarıdır.
- Yeni trafik yalnızca 150 m içinde çizilir. Mod/pozisyon ve trafik görünürlüğü çizim sayısını değiştirir; tek bir sabit draw sayısı bütün şehri temsil etmez.
- uploadBytes bütün idle örneklerde sıfır: bu beklenen sabitliktir, eksik alan değildir. Hasar deformasyonu kondisyon değişiminde, partiküller aktifken upload yapar; bu örnekler o yolların bütçesini onaylamaz.
- Heap min/max kısa oturum aralığıdır; GC yüzünden değişir. Bellek sızıntısı yok / tamamen optimize iddiası değildir.
- Renderer ANGLE/SwiftShader yazılım grafik sürücüsüdür. RAF aralığından donanım için 60 FPS veya telefon için 30 FPS sonucu çıkarılmaz. JS callback süresi ayrı GPU zamanı değildir.
- Kamera, geometri ve particle sistemi korunmuş temelden türetilmiştir. Yeni fizikli aktörler CPU yükü getirir; gerçek cihaz p95, termal ve uzun süreli test açık.
- Veriler aynı ölçüm aracıyla toplanmıştır; diğer test süreçleri bitirildikten sonra nihai probe sıralı çalıştırıldı. Fiziksel cihaz veya GPU karşılaştırması yapılmadı.
