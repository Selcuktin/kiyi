# Değişiklik oncesi karar kaydı

PROBLEM: Kayıt aktarımı ve kalıcı hasar/onarım zinciri eksik; V2V bir API ama oynanışa bağlı değil.
CURRENT BEHAVIOR: v2 export reddi; reset ücretsiz repair; damaged car mechanical state okunmuyor; route bot fizik dışı.
TARGET BEHAVIOR: Uyumlu ve güvenli import; araç bazlı kondisyon; açık/ödüllü onarım; çift impulse; bounded shared-physics actors.
IMPLEMENTATION: core additive API, ayrı dynamics modülü, küçük app/renderer/template yamaları. Orijinal kaynak kopyası korunur.
RISK: Save backup kirlenmesi, hasarlı starter ile progression kilidi, botların kapıları kaçırması, GPU maliyeti ve HUD taşması.
TEST PLAN: Eski testlerin tümü + adversarial kayıt + app import + pair momentum/ayrışma + autonomous laps + gerçek tuş/touch + ekranlar.
ROLLBACK: Arşivden açılan kaynak /data/kiyi altında değişmez; teslimde diff ve kaynak SHA manifesti bulunur.

Gate politikası: Tüm A–F geçmeden hiçbir faz COMPLETE değil. C insan eğlence testi, E donanım performansı bu ortamda kapanmaz. Yardımcı enum/API varlığı feature complete sayılmaz.
