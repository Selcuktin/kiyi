# KIYI — COLLISION AUDIT

Tarih: 2026-09-09. İncelenen kaynak: kiyi-phase0.rar.

## Mevcut ve korunacak
Dört collision enum, göreli yaklaşma, yüzey normalizasyonu, sekiz hasar bölgesi ve feedback var.

## Kaynak kanıtı
core.js: contact, Vehicle.collideWith/step; feedback.js: Bus

## Açıklar / teknik borç
collideWith tek taraflıdır; diğer araca momentum vermez. app tick rakipleri çarpışma çözücüsüne sokmaz. Sürekli temas global cooldown kullanır.

## Önerilen değişiklik
Çift yönlü impulse, kütle ağırlıklı ayırma, yaklaşma/uzaklaşma ve enerji testleri; hareketli aktörleri aynı adımda çöz.

## Sahip ve kabul
OWNER: COLLISION. Dosyalar sırayla tek integratör tarafından değiştirilecek. Statik bulgu runtime sonucu sayılmaz. İnsan playtest, fiziksel mobil/kol ve donanım GPU sonucu ayrıca gerekir.
