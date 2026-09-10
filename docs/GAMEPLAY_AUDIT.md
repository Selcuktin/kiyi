# KIYI — GAMEPLAY AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Free roam, sprint, circuit, trial; sıralı/yönlü kapılar, ceza, sonuç, ödül ve hayalet mevcut.

## Kaynak kanıtı
core.js: Race.advance/respawn, Progress.finish; app.js: start/toMenu/finish

## Açıklar / teknik borç
start ve toMenu vehicle.reset() çağrıları hasarı bedelsiz siler. TOTALLED kısa recovery sonrası yeniden motor gücü alır.

## Önerilen değişiklik
Kalıcı araç kondisyonu, açık onarım işlemi, başarısız yarışta ödülsüz sonuç. Golden yarış henüz kabul edilmedi.

## Sahip ve kabul
OWNER: GAMEPLAY. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
