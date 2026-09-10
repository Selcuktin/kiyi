# KIYI — Teknik borç sınıflandırması

Öncelik P0..P4 hata önceliğidir; Phase 0..8 ile aynı kavram değildir. Aşağıdaki durumlar bu entegrasyon adayının kapsamıdır, oyun genelinde sıfır hata iddiası değildir.

| ID | Sınıf | Öncelik | Kaynak / sorun | Karar |
|---|---|---|---|---|
| SAVE-IMPORT | Correctness | P2 | app.js v1-only kapı yeni exportu reddediyordu | migrate ile hizalı import; gerçek dosya testi |
| SAVE-FUTURE | Veri güvenliği | P1 risk | Yeni sürüm kaydı okunamadığında sonraki save yazımı üzerine geçebilirdi | writeBlocked, açık UI uyarısı; ileri sürüm reddi |
| SAVE-BACKUP | Veri güvenliği | P1 risk | Bozuk canlı kayıt sağlam yedeği kirletiyordu | validasyon + karantina; quota testleri |
| DAMAGE-RESET | Gameplay/ekonomi | P2 | Menü/retry hasarı bedelsiz siliyordu | v3 filo kondisyonu; switch/reload UI testi |
| DAMAGE-MECHANICS | Eksik entegrasyon | P2 | ENGINE/SUSPENSION/STEERING/BODY sadece sayaçtı | Sınırlı mekanik katsayılar, temiz araç regresyonu |
| DAMAGE-REPAIR | Eksik akış | P2 | Sonuç garaj onarımı söylüyor ama işlem yoktu | Ücretli tam, finiş bakımı, starter kısmi destek |
| V2V-WIRING | Eksik entegrasyon | P2 | Enum/API var ama rakipler temas etmiyordu | Çift impulse + ortak Vehicle; tarayıcı temas testi |
| AI-ROUTE | Mimari | P2 hedef farkı | Rota üzerine doğrudan pozisyon ataması | Yeni fiziksel driver; eski AI referansı korunur |
| AI-CONTENT | İçerik/kalite | P3 | Overtake/block/kişilik/racing-line derinliği yok | Phase 4 açık; 'gelişmiş AI tamam' denmez |
| LOW-IMPACT | Tuning | P3 | Düşük hız tekrarlı çarpma birikimi agresif olabilir | İnsan oyun testi ve zaman pencereli tuning açık |
| PAIR-COOLDOWN | Mimari/tuning | P3 | Contact cooldown araç genelinde, çift-temas bazında değil | Aynı anda çok hedef senaryoları genişletilecek |
| WORLD-CONTENT | İçerik | P3 | Üç district etiketi ve tek şehir halkası | Phase 3, 4 kabulü yapılmadı |
| FRAME-ALLOC | Performance | P4 | Vehicle.step snapshot ve app/system bazı nesneleri tahsis ediyor | 'Sıfır allocation' iddiası yok; profiling sonrası hedefli refactor |
| DRAW-COUNTER | Ölçüm | P4 | Sky çağrısı stats dışında kalıyordu | Gerçek drawArrays probe ile sayıldı, counter düzeltildi |
| SMOKE-STYLE | Görsel kalite | P4 | Basit billboard smoke, sıralama/biçim polish'i sınırlı | Havuzlu işlevsel efekt; final art kalite kabulü yok |
| SAVE-DOWNGRADE | Uyumluluk | P3 | Eski sürümlerin yeni schema'yı koruyacağı garanti değil | v3 dosyası eski oyuna aktarılmaz; eski export ayrı tutulur |
| RELEASE-EVIDENCE | Kabul | Gate C/E | İnsan eğlence, gerçek telefon/gamepad/GPU kanıtı yok | Fazlar COMPLETE değil; donanım matrisi açık |

## Bağımlılık ve conflict riski

`core.js` kayıt/fizik/çarpışma bölümleri sıralı değiştirildi; tek dosyada paralel yazıcı yok. `app.js` tek integratörün alanı. `dynamics.js` yeni AI/traffic modülü; `systems.Rivals` geriye dönük test referansı. `models.js` deformasyon yardımcı fonksiyonu cache geometriyi değiştirmez. `renderer.setDamage` yalnız kondisyon değişiminde upload eder. Test dosyaları silinmedi.

## Test sözleşmesi değişiklikleri

1. SAVE_VERSION 2 → 3 nedeniyle migration süitinin sürüm beklentileri güncellendi; v1 ve v2 senaryoları korunup v3 eklendi.
2. `test-v2.cjs` nitro senaryosu 12 saniye sonunda dünya sınırına çarpıp TOTALLED olabiliyordu. Son nitro yeniden-basış deneyi için araç kondisyonu temizlenir; nitro assertion'ları kaldırılmadı. TOTALLED kalıcı motor kesme ayrı bağımsız testtedir.
3. Yeni browser testinin ilk başlangıç verisi her navigasyonda addInitScript ile kurulunca file-origin reload davranışında kayıt sıfırlanıyordu. Test başlangıcı normal sayfa yüklemesinden sonra bir kez yazılan localStorage verisine taşındı; gerçek oyun kalıcılığı ayrı yeniden üretimle doğrulandı.
4. İlk performans probe'u test aracının RAF polling callback'lerini de sayıyordu. Nihai probe yalnız gerçek WebGL çizimi içeren callback'leri örnekler. Sıfır-draw polling örnekleri performans kanıtı olarak kullanılmaz.
