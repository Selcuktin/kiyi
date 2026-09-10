# KIYI — PHYSICS AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Sabit 1/60 accumulator, en çok altı catch-up adımı; arcade-3 ileri/geri, el freni, nitro kilidi, zemin ve rampa mevcut.

## Kaynak kanıtı
core.js: Vehicle.step; app.js: frame

## Açıklar / teknik borç
Hasar ENGINE/SUSPENSION/STEERING/BODY alanlarında birikir fakat sürüş katsayıları bunları okumaz. Büyük dt simülasyon zamanını düşürür.

## Önerilen değişiklik
Hasarsız araç davranışını koruyan sınırlı katsayılar; hasarlı trial ghost uygunluğu; deterministik regresyon.

## Sahip ve kabul
OWNER: PHYSICS. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
