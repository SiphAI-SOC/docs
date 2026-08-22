## Ne işe yarıyor

`src/core/interfaces/alert_provider.py` — Kibana'nın `.alerts-*` sistem index'inden alert sorgulamak için soyut sözleşme (`AlertProvider`, ABC) + Elasticsearch implementasyonu (`ElasticsearchAlertProvider`). Bu doküman modülün kendisini kapsar; `scripts/query_alerts.py` dev CLI'ı bu issue kapsamında kaldırıldı, yerini `tests/core/interfaces/test_alert_provider.py`'deki unit testler aldı — canlı Kibana'ya karşı elle test için bkz. [[AlertProvider - query_alerts.py Kullanımı]] (arşiv, güncel değil).

## Sorumluluk

İki metod bu görevin kapsamında:

- **`search_alerts(kql_query, severity, status, time_range_start, time_range_end, page, page_size)`** — filtrelerden bir ES bool query kurar (`_build_query`), `.alerts-*` üzerinde arar, `@timestamp desc` sıralar, sayfalar. Dönen her hit `{"_id": ..., **_source}` olarak düzleştirilir.
- **`get_alert_by_id(alert_id)`** — tek alert'i `_id` ile getirir. `.alerts-*` bir wildcard olduğu için `client.get()` kullanılamaz (get API wildcard desteklemiyor); bunun yerine `{"ids": {"values": [alert_id]}}` query'siyle `client.search(size=1)` kullanılır. Bulunamazsa `None` döner.

Modüldeki diğer metodlar (`get_alert_fields`, `update_alert_status`, `add_alert_tags`) bu görevin kapsamı dışında — kendi test/docs görevleri ayrı (bkz. issue #27 görev dağılımı).

## Kullanım örneği

```python
from src.core.config.settings import get_settings
from src.integrations.elasticsearch.service import ElasticsearchService
from src.core.interfaces.alert_provider import ElasticsearchAlertProvider

es = ElasticsearchService(get_settings())
await es.connect()
provider = ElasticsearchAlertProvider(es)

# son 24 saatteki kritik/açık alert'ler
result = await provider.search_alerts(
    severity="critical",
    status="open",
    time_range_start="now-24h",
    page=1,
    page_size=20,
)
# result == {"alerts": [...], "total": N, "page": 1, "page_size": 20}

alert = await provider.get_alert_by_id("<kibana.alert.uuid>")
# alert is None if not found
```

`alert_id`, Kibana dokümanının `kibana.alert.uuid` alanı — `kibana.alert.rule.uuid` (rule ID) ile karıştırılmamalı, bkz. [[AlertProvider - query_alerts.py Kullanımı]].

## Gerekli env değişkenleri / bağımlılıklar

- `ELASTICSEARCH_HOST` zorunlu; auth için `ELASTICSEARCH_API_KEY` **veya** `ELASTICSEARCH_USERNAME`/`ELASTICSEARCH_PASSWORD`
- ES API key'inin `.alerts-*` üzerinde `read` privilege'ı olmalı — yoksa hata fırlamaz, sessizce boş/`null` döner
- Bağımlılık: `src.integrations.elasticsearch.service.ElasticsearchService` (bağlı, `.client` dolu olmalı)

## Testler

`tests/core/interfaces/test_alert_provider.py` — `es_service.client.search` mock'lanarak (gerçek ES'e çağrı yok):

- `search_alerts`: filtresiz `match_all`, severity/status/time-range term+range filtreleri, KQL'in `must` clause'una eklenmesi, sayfalama (`from_` hesabı), hit → alert düzleştirme
- `get_alert_by_id`: bulundu/bulunamadı, `ids` query kullanıldığının doğrulanması (wildcard `get()` yerine)

Çalıştırma:

```bash
uv run pytest tests/core/interfaces/test_alert_provider.py -v
```

## Bilinen sınırlamalar

- Yetkisiz/yanlış index privilege'ı durumunda ES hata fırlatmaz, sessizce boş sonuç döner — çağıran taraf bunu ayırt edemez
- `_build_query`'nin kendisi ayrıca birim test edilmedi, davranışı `search_alerts` üzerinden dolaylı doğrulandı
- Gerçek Kibana bağlantısına karşı entegrasyon testi yok (bu görevin kapsamı dışında, `-m integration` marker'ı projede henüz tanımlı değil)
