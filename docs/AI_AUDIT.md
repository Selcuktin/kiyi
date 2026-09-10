# KIYI — AI AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Üç farklı spec/lane/max içeren rota aktörü, virajda hedef hız, kapı ve tur sıralaması var.

## Kaynak kanıtı
systems.js: pathAt, Rivals.step/position

## Açıklar / teknik borç
Aktör pozisyonu pathAt ile atanır; fiziksel yan çarpışma ve toparlanma yoktur. Eski metindeki sabit 9.1 m/s iddiası bu kaynakla doğrulanmaz.

## Önerilen değişiklik
Eski Rivals test referansı korunarak ortak Vehicle kullanan fiziksel takipçi, kaçınma ve toparlanma için ayrı kabul testleri.

## Sahip ve kabul
OWNER: AI. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
