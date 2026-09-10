# Bağımlılıklar ve dosya sahipliği

core → feedback → systems → models → renderer → app → build
core + systems → dynamics (yeni aktör modülü) → app / renderer

P0 ölçüm/kayıt güvenliği → P1 çift çarpışma/hasar/onarım → P2 handling → Golden Race aday kapısı → P3 dünya/trafik içerik → P4 AI/yarış → P5 araç/garaj → P6 kariyer → P7 art/audio/VFX → P8 release.

P0/P1 hata önceliği faz numarası değildir. P0/P1 hata varken yeni içerik durur.

| Dosya | Tek yazma sahibi |
|---|---|
| core.js | Physics/Collision; save bölümü Architecture ile sıralı entegrasyon |
| dynamics.js | AI/Traffic |
| systems.js | AI/Camera |
| models.js | Vehicle art |
| renderer.js | Graphics |
| app.js | Lead integrator |
| template.html | UI |
| test-*.cjs, qa | QA |

Bu oturumda gerçek paralel alt ajan çalıştırıldığı iddia edilmez; roller tek integratörle sırayla yürütülür.
