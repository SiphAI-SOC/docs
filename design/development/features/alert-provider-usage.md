## Ne işe yarıyor

`scripts/query_alerts.py` — `AlertProvider` (`src/core/interfaces/alert_provider.py`) içindeki `search_alerts()` ve `get_alert_by_id()`'yi elle test etmek için dev/debug CLI'ı. Ürünün kendisi değil, sadece kod test aracı (asıl tüketici ileride REST API / MCP / Telegram olacak).

## Kullanım

```bash
cd ai-soc-project
uv sync   # ilk seferde

# son 24 saatteki alert'ler
uv run python scripts/query_alerts.py search --since now-24h --page-size 5

# filtreli arama
uv run python scripts/query_alerts.py search --severity critical --status open --kql "host.name: contabo-elastic"

# tek alert (ID ile)
uv run python scripts/query_alerts.py get <alert_id>
```

`--since`/`--until` Elastic date-math kabul eder: `now-3h`, `now-24h`, `now-7d`, ISO tarih de olur.

Gerekli: `.env` içinde `ELASTICSEARCH_HOST`, `ELASTICSEARCH_API_KEY` (veya USERNAME/PASSWORD) dolu olmalı.

## Alert ID nasıl bulunur (Kibana'dan)

**Kritik nokta:** iki farklı UUID var, karıştırılıyor:

| Alan | Ne olduğu |
|---|---|
| `kibana.alert.uuid` (= doküman `_id`) | **Alert'in kendi ID'si** — `get_alert_by_id()` bunu arıyor |
| `kibana.alert.rule.uuid` | Alert'i üreten **rule'un** ID'si — sabit, aynı rule her tetiklendiğinde farklı alert üretir ama rule ID değişmez |

Kibana → Alerts sekmesi → ilgili satırı genişlet → **`kibana.alert.uuid`** alanına bak (rule.uuid değil). O değeri `get_alert_by_id()`'ye ver.

## Index deseni notu

Alert'ler `alerts-*` gibi görünen bir isimde değil, Kibana'nın **hidden sistem index'i** `.alerts-*` altında tutuluyor (başında nokta var — rule tipine göre alt-pattern değişir, örn. `.alerts-observability.threshold.alerts-default-*`, `.alerts-security.alerts-*`). `AlertProvider` içindeki `ALERTS_INDEX` sabiti bunu kapsayacak şekilde `.alerts-*` olarak ayarlı.

API key'in bu index'lere (ve rule'un okuduğu ham log index'ine, örn. `logs-*`) `read` privilege'ı olması gerekiyor — yoksa sorgu hata vermez, sessizce boş/`null` döner (ES, key'in yetkisi olmayan index'leri wildcard aramada atlıyor).
