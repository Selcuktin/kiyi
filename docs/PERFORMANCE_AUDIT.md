# KIYI — PERFORMANCE AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Matris ring, tek statik şehir buffer, GPU cache ve sabit partikül havuzu mevcut.

## Kaynak kanıtı
renderer.js: scratch/drawVehicle/render; systems.js: interpolate

## Açıklar / teknik borç
Sıfır tahsis iddiası doğru değil: inline wheel dizileri, render option nesnesi ve interpolate spread var. stats sky draw çağrısını saymıyor. Yeni gerçek GPU ölçümü yok.

## Önerilen değişiklik
Sky sayacını düzelt; yeni actor/mesh havuzunu sabitle; tarayıcı probe ham verisini sakla. SwiftShader FPS ürün hedefi değildir.

## Sahip ve kabul
OWNER: PERFORMANCE. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
