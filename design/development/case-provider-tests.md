# Case Provider Testleri (`ElasticsearchCaseProvider`)

`tests/core/interfaces/test_case_provider.py` — `src/core/interfaces/case_provider.py` implementasyonunun **sözleşme testleri**. Gerçek ES'e gitmez; `es_service` bir `MagicMock`, client metotları `AsyncMock`'tur (bkz. fixture'daki "TUZAK" yorumu: settings alanları Mock kalırsa `client` property'si truthy görüp yanlış dala düşer).

## Sayılar

| Dosya | Test |
|---|---|
| `tests/core/interfaces/test_case_provider.py` | **24** |
| `tests/core/test_elasticsearch_service.py` | 10 |
| `tests/integrations/elasticsearch/test_service_api_key.py` | 12 |
| **Toplam suite** | **46** |

```bash
uv run pytest tests/core/interfaces/test_case_provider.py -v   # sadece bu dosya
uv run pytest -q                                               # tümü (46)
```

Pytest uyumu: sınıf gruplaması `Test*` (constructor'suz), metot/dosya adları `test_*`, `asyncio_mode = "auto"` sayesinde async testler dekoratörsüz, plain `assert`. `pyproject.toml`'daki `testpaths = ["tests"]` guard'ı scripts altını toplamaya dahil etmez.

## Testlerle sabitlenen sözleşme kararları

### 1. Açık atif (explicit author) — create ve comment simetrisi

- `create_case`: boş `author` → `ValueError` (zaten vardı).
- `add_comment`: boş `author` → artık aynı `ValueError` (**bu iş sırasında eklendi**); öncesi sessizce `{"username": ""}` yazabiliyordu.
- Test: hata fırlatırken hem attachment index'i hem `total_comments` sayaç update'i **hiç çağrılmaz** — yani yan etki yok.

### 2. `in_progress_at` — write-once semantiği

Durum kodları: 0=open, 10=in-progress, 20=closed. Kod (`update_case_status`):

```python
if status == 10 and not case["cases"].get("in_progress_at"):
    case["cases"]["in_progress_at"] = now_iso
```

Neden önemli: bu alan **ilk müdahale zamanıdır** (MTTA/SLA metriği). Case reopen edilip tekrar 10'a alınırsa damga ezilirse metrik bozulur. Üç test davranışı kilitler:

| Senaryo | Beklenen |
|---|---|
| 0 → 10 (ilk geçiş) | damga vurulur, ISO parse edilebilir |
| 20 → 10 (reopen) | **orijinal damga korunur**, ezilmez |
| herhangi → 20 vb. | key belgeye hiç eklenmez |

`.get()` inceliği: eksik key de ES'ten gelen `"null"` da `None`'a düşer → tek koşul iki durumu kapsar.

### 3. `client` property — en az yetkili ayrı oturum

- `ELASTICSEARCH_CASE_API_KEY` doluysa: `_build_client(case_api_key)` ile **ayrı client kurulur ve cache'lenir** (ikinci erişim yeniden kurmaz).
- Key yok ya da **boş string** ise (`.env` tuzağı): ana cliente sessiz fallback.
- `close()`: yalnızca ayrı client'ı kapatır, paylaşılan ana cliente dokunmaz; hiç kurulmadan çağrılırsa güvenli no-op.

### 4. Diğer kapsananlar

- `create_case` doküman şekli: Kibana konvansiyonu (`type: cases`, `namespaces`, `owner: securitySolution`, `settings.syncAlerts`), `alert_ids → references` eşlemesi, `cases:{uuid4()}` id formatı, profile_uid opsiyonelliği.
- `get_case`: bulunamayan → `None` (NotFoundError yutulur), bulunan → `id` ile merge.
- `add_comment`: `.cases-attachments` doküman şekli + benzersiz `attachment_id` + Painless `total_comments` artırımı.
- `list_cases`: zorunlu `type=cases` filtresi, `created_at desc` sıra, status/severity term filtreleri, `from_=(page-1)*page_size` ofset hesabı, hit düzleştirme + total.

## Bu işin geçmişi

Test dosyası önceki oturumda başlayıp yarım kalmıştı; bu turda tamamlananlar:

1. `in_progress_at` yaşam döngüsü üçlüsü (en kritik boşluk — kodun en çetrefilli davranışı hiç sınanmıyordu)
2. `add_comment` author sözleşmesi (**provider'da tek satırlık davranış değişikliği** ile birlikte)
3. `client` property kenar durumları (no-op close, boş string key)

Ruff tarafında dosyada `UP017` modernizasyonu uygulandı (`timezone.utc` → `datetime.UTC`; py311 alias, salt sözdizimsel) + artık kullanılmayan import temizliği. Davranış farkı yok — düzeltme sonrası 24/24 yeşil.

Sahip: @sena · İlgili PR: case-provider dalı (elastic service PR'ından bağımsız)
