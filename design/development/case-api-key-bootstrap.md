# Case Yetkilendirme: Named User Approach

## Ne işe yarıyor

Case işlemleri (create/comment/list) `.kibana_alerting_cases_*` gibi restricted sistem index'lerine yazar. Bu index'lere ES 9.x'te API key ile yazma **mümkün değil** (403 verir). Çözüm olarak `siphai-case-writer` adında ayrı bir named user + rol oluşturuldu.

## Neden API key değil?

ES 9.x'te `allow_restricted_indices: true` bayrağı API key role descriptor'larında **çalışmıyor** — bayrak ne olursa olsun restricted index'e yazma engelleniyor. Canlı testlerle doğrulandı:

| Yöntem | Sonuç |
|---|---|
| API key + `allow_restricted_indices: true` | ❌ 403 |
| Named user + `allow_restricted_indices: true` | ✅ Yazabiliyor |
| Named user + cluster yetkisi yok | ✅ 403 (least-privilege) |

Kıyas: Kibana'nın kendi `kibana_system` hesabı da named user + `allow_restricted_indices: true` ile çalışır.

## Mimari

```
elastic (superuser)
  └─ connect() → ana client (alert operasyonları)

siphai-case-writer (named user)
  └─ case_client → ayrı basic-auth client (case operasyonları)
```

`service.py` içindeki `case_client` property:
- `ELASTICSEARCH_CASE_USERNAME` + `ELASTICSEARCH_CASE_PASSWORD` tanımlıysa → ayrı client döndürür
- Tanımlı değilse → ana client'a döner

`case_provider.py` `client` property'si doğrudan `es.case_client` kullanır.

## En az yetki ilkesi (rol)

```python
# ES'te oluşturulan rol:
{
    "indices": [{
        "names": [".kibana_alerting_cases_*", ".cases-attachments"],
        "privileges": ["read", "write", "create_index"],
        "allow_restricted_indices": True,   # restricted index yazımı için zorunlu
    }]
}
```

- Cluster yetkisi yok → `_cluster/health` bile 403
- Sadece iki index pattern'ine erişim → `.alerts-*` gibi 다른 indexlere yazamaz
- `allow_restricted_indices: true` → sistem index'lerine yazma izni

## Env değişkenleri

| Değişken | Rolü |
|----------|------|
| `ELASTICSEARCH_HOST` + auth | Ana bağlantı (superuser) |
| `ELASTICSEARCH_CASE_USERNAME` | Case kullanıcısı (`siphai-case-writer`) |
| `ELASTICSEARCH_CASE_PASSWORD` | Case kullanıcısı şifresi |

## Canlı doğrulama (2026-08-25)

| Test | Sonuç |
|---|---|
| Okuma (search) | ✅ 5 case döndü |
| Yazma (update) | ✅ `total_comments:200` |
| OCC conflict | ✅ `409 version_conflict_engine_exception` |
| Yetki sınırı (cluster health) | ✅ `403 unauthorized` |
| Yanlış index (wildcard) | ✅ `400 illegal_argument_exception` |

## Testler

`tests/integrations/elasticsearch/test_service_api_key.py` — 5 unit test:

- Credentials yoksa ana client'a dönüş
- Credentials varsa ayrı basic-auth client
- Sadece username tanımlıysa ana client'a dönüş
- Sadece password tanımlıysa ana client'a dönüş
- Boş string değerler tanımsız sayılır

```bash
uv run pytest tests/integrations/elasticsearch/test_service_api_key.py -v
```

## Bilinen sınırlamalar

- CA cert verilmiyorsa `verify_certs=False` ile bağlanır (servisin mevcut davranışı)
- Key rotation/manuality: kullanıcı şifresi değiştirilirse `.env`'de de güncellenmeli
- Henüz lifespan'a bağlanmadı — çağrı sorumluluğu çağırandadır
