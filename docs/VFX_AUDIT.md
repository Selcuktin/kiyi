# KIYI — VFX AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
384 kapasiteli SoA pool, spark/smoke/dust; nitro alevi, feedback vignette, kamera shake mevcut.

## Kaynak kanıtı
renderer.js: ParticlePool; feedback.js profiles

## Açıklar / teknik borç
Kalıcı motor dumanı, deformasyon, kırık ışıklar ve skid marks yok. Pool.update pause sırasında render dt ile ilerleyebilir.

## Önerilen değişiklik
Hasar dumanı sabit adımda düşük oran; gövde deformasyonunu geometri değişiminde hesapla; pause efekt zamanını da dondur.

## Sahip ve kabul
OWNER: VFX. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
