# KIYI — UI AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Türkçe responsive menü, garaj, HUD, mini harita, touch, focus trap, pause/result ve fatal ekranı mevcut.

## Kaynak kanıtı
template.html; app.js: garage/hud/show/importSave

## Açıklar / teknik borç
v2 export v1-only import tarafından reddedilir. Hasar yalnız debug/sonuçta görülebilir. Onarım düğmesi yok. Kayıt kurtarılsa bile metin yeni başlangıç der.

## Önerilen değişiklik
İçe aktarma kapısını migrate ile hizala; hasar HUD, garaj onarımı, erişilebilir efekt seçenekleri ve doğru kurtarma mesajları.

## Sahip ve kabul
OWNER: UI. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
