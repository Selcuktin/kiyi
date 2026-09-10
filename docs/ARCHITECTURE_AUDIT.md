# KIYI — ARCHITECTURE AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
core.js → feedback.js / systems.js → models.js → renderer.js → app.js. build.py bu sırayla tek offline HTML üretir. Kaynak modüller korunacak.

## Kaynak kanıtı
core.js: Vehicle, Race, Progress; app.js: tick/frame; renderer.js: render

## Açıklar / teknik borç
Minify edilmiş uzun satırlar incelemeyi zorlaştırıyor. app.js sahipliği tek integratörde; kaynak biçimi toplu rewrite edilmeyecek.

## Önerilen değişiklik
Yeni hareketli aktörler ayrı dynamics.js içinde; core temel fizik ve çift çarpışma sözleşmesine sahip.

## Sahip ve kabul
OWNER: ARCHITECTURE. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
