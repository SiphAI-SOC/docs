---
title: pydantic-guide
---

# Pydantic + Elasticsearch — Kodlama Kılavuzu (Salı-Perşembe)

**Hedef:** Elasticsearch mock data'sıyla IncomingAlarm + TriageResult model'lerini yazmak

**Zaman:** 4 gün, hergün ~1.5 saat

**Outcome:** GitHub'da `/src/models/` klasöründe 2 Python dosyası + 5 test

---

## Hafta 1 Takvimi

```
Pazartesi   → Elasticsearch crash course (90 min, tüm ekip)
Salı        → IncomingAlarm model yazma (Agent Devs)
Çarşamba    → TriageResult model yazma (Agent Devs)
Perşembe    → Constraints + Advanced validation (Agent Devs)
Cuma        → Tüm ekip demo + özet
```

---

## SALÍ GÜNÜ: IncomingAlarm Model

### Adım 1: Elasticsearch Mock Data'sını İndir (15 min)

Dosya: `/docs/elasticsearch_mock_data.json`

```json
[
  {
    "comment": "Mesai dışında admin login — TEHLİKELİ",
    "alert_id": "alert-001",
    "timestamp": "2025-07-27T04:00:00Z",
    "source_ip": "203.0.113.45",
    "destination_ip": "10.0.0.1",
    "user": "admin",
    "event.type": "authentication",
    "event.outcome": "success",
    "event.reason": "Valid password"
  },
  {
    "comment": "Normal saat user login — ZARARSIZ",
    "alert_id": "alert-002",
    "timestamp": "2025-07-27T10:30:00Z",
    "source_ip": "192.168.1.100",
    "destination_ip": "10.0.0.1",
    "user": "employee",
    "event.type": "authentication",
    "event.outcome": "success",
    "event.reason": "Valid password"
  },
  {
    "comment": "5x başarısız login — BRUTE FORCE",
    "alert_id": "alert-003",
    "timestamp": "2025-07-27T15:00:00Z",
    "source_ip": "198.51.100.50",
    "destination_ip": "10.0.0.1",
    "user": "admin",
    "event.type": "authentication",
    "event.outcome": "failure",
    "event.reason": "Invalid password"
  }
]
```

### Adım 2: `src/models/incoming_alarm.py` Dosyası Oluştur (30 min)

```python
"""
Elasticsearch webhook'tan gelen alarm modeli.

Bu class Elasticsearch'ten gelen JSON'u doğrular.
Yanlış field varsa veya tipi yanlışsa HATA verir.
"""

from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional

class IncomingAlarm(BaseModel):
    """Elasticsearch webhook'tan gelen raw alarm"""
    
    # Zorunlu alanlar (her alarm'da olmalı)
    alert_id: str = Field(
        ..., 
        description="Elasticsearch tarafından atanan unique ID"
    )
    timestamp: datetime = Field(
        ..., 
        description="Event zamanı (ISO 8601 format)"
    )
    source_ip: str = Field(
        ..., 
        description="Saldırgan/event kaynağı IP'si",
        pattern=r"^(\d{1,3}\.){3}\d{1,3}$"  # IP doğrulaması
    )
    destination_ip: str = Field(
        ..., 
        description="Hedef IP'si",
        pattern=r"^(\d{1,3}\.){3}\d{1,3}$"
    )
    user: str = Field(
        ..., 
        description="Etkilenen kullanıcı adı",
        min_length=1,
        max_length=100
    )
    
    # Elasticsearch'teki "event.type" ve "event.outcome"
    # alias kullanıyoruz çünkü Python'da "event.type" valid değişken adı değil
    event_type: str = Field(
        ..., 
        alias="event.type",
        description="Event tipi (authentication, file_access, vb.)"
    )
    event_outcome: str = Field(
        ..., 
        alias="event.outcome",
        description="Sonuç (success, failure)"
    )
    event_reason: str = Field(
        ..., 
        alias="event.reason",
        description="Neden (Valid password, Invalid password, vb.)"
    )
    
    # Opsiyonel alanlar (olmasa da sorun yok)
    raw_log: Optional[str] = Field(
        default=None,
        description="Orijinal log mesajı (opsiyonel)"
    )
    
    class Config:
        # Pydantic'e "alias'ları kabul et" der
        # Yani webhook "event.type" gönderirse, model'i tanır
        populate_by_name = True


# MODEL KULLANIM ÖRNEĞI:
if __name__ == "__main__":
    # Elasticsearch'ten gelen örnek webhook payload'ı
    webhook_payload = {
        "alert_id": "alert-001",
        "timestamp": "2025-07-27T04:00:00Z",
        "source_ip": "203.0.113.45",
        "destination_ip": "10.0.0.1",
        "user": "admin",
        "event.type": "authentication",  # alias ile
        "event.outcome": "success",
        "event.reason": "Valid password"
    }
    
    # Pydantic doğrulama + parsing
    alarm = IncomingAlarm(**webhook_payload)
    
    # Kullanım
    print(f"Alert ID: {alarm.alert_id}")
    print(f"User: {alarm.user}")
    print(f"Zaman: {alarm.timestamp}")
    print(f"Event Type: {alarm.event_type}")  # alias ile "event.type" parse edildi
```

### Adım 3: Test Yaz — `tests/test_incoming_alarm.py` (30 min)

```python
"""
IncomingAlarm model testi.

Test Cases:
1. Geçerli alarm → başarılı
2. Yanlış IP format → hata
3. Zorunlu field eksik → hata
4. alias ile gelen "event.type" → doğru parse
"""

import pytest
from datetime import datetime
from src.models.incoming_alarm import IncomingAlarm
from pydantic import ValidationError

# TEST 1: Geçerli alarm
def test_incoming_alarm_valid():
    """Doğru formatta alarm gelirse başarılı olmalı"""
    alarm = IncomingAlarm(
        alert_id="alert-001",
        timestamp="2025-07-27T04:00:00Z",
        source_ip="203.0.113.45",
        destination_ip="10.0.0.1",
        user="admin",
        **{"event.type": "authentication"},  # alias
        **{"event.outcome": "success"},
        **{"event.reason": "Valid password"}
    )
    
    assert alarm.alert_id == "alert-001"
    assert alarm.user == "admin"
    assert alarm.event_type == "authentication"  # alias parse edildi

# TEST 2: Yanlış IP formatı
def test_incoming_alarm_invalid_ip():
    """Yanlış IP format'ı → ValidationError"""
    with pytest.raises(ValidationError):
        IncomingAlarm(
            alert_id="alert-001",
            timestamp="2025-07-27T04:00:00Z",
            source_ip="999.999.999.999",  # Invalid IP!
            destination_ip="10.0.0.1",
            user="admin",
            **{"event.type": "authentication"},
            **{"event.outcome": "success"},
            **{"event.reason": "Valid password"}
        )

# TEST 3: Zorunlu field eksik
def test_incoming_alarm_missing_user():
    """user field'ı eksik → ValidationError"""
    with pytest.raises(ValidationError):
        IncomingAlarm(
            alert_id="alert-001",
            timestamp="2025-07-27T04:00:00Z",
            source_ip="203.0.113.45",
            destination_ip="10.0.0.1",
            # user EKSIK!
            **{"event.type": "authentication"},
            **{"event.outcome": "success"},
            **{"event.reason": "Valid password"}
        )

# TEST 4: JSON → Model parsing
def test_incoming_alarm_from_json():
    """Elasticsearch webhook JSON'u → Model"""
    webhook_json = {
        "alert_id": "alert-002",
        "timestamp": "2025-07-27T10:30:00Z",
        "source_ip": "192.168.1.100",
        "destination_ip": "10.0.0.1",
        "user": "employee",
        "event.type": "authentication",
        "event.outcome": "success",
        "event.reason": "Valid password"
    }
    
    alarm = IncomingAlarm(**webhook_json)
    assert alarm.user == "employee"
    assert alarm.event_outcome == "success"

# TEST 5: Raw log opsiyonel
def test_incoming_alarm_optional_raw_log():
    """raw_log olmasa da OK"""
    alarm = IncomingAlarm(
        alert_id="alert-001",
        timestamp="2025-07-27T04:00:00Z",
        source_ip="203.0.113.45",
        destination_ip="10.0.0.1",
        user="admin",
        **{"event.type": "authentication"},
        **{"event.outcome": "success"},
        **{"event.reason": "Valid password"}
        # raw_log YOKSUN, ama OK (opsiyonel çünkü)
    )
    
    assert alarm.raw_log is None

# Koş: pytest tests/test_incoming_alarm.py -v
```

### Adım 4: Çalıştır ve Debug (15 min)

```bash
cd siphai-soc

# 1. Model'i manual test et
python src/models/incoming_alarm.py

# Beklenen output:
# Alert ID: alert-001
# User: admin
# Zaman: 2025-07-27 04:00:00
# Event Type: authentication

# 2. Testleri çalıştır
pytest tests/test_incoming_alarm.py -v

# Beklenen: 5 passed ✓
```

### Commit (5 min)

```bash
git add src/models/incoming_alarm.py tests/test_incoming_alarm.py
git commit -m "feat: IncomingAlarm model + tests (Pydantic + Elasticsearch)"
git push origin feature/hafta-1-pydantic
```

---

## ÇARŞAMBA GÜNÜ: TriageResult Model

### Adım 1: Struktur Tasarımı (15 min)

LLM'ye şu soruyu sorsunuz:
> "Bu alarm'ı triage et. Severity'i (low/medium/high/critical), MITRE ATT&CK kategori'sini (T1078 gibi), ne yapılması gerektiğini (isolate_host gibi) ve ne kadar emin olduğunu (0.0-1.0 arası) söyle."

LLM'nin cevabı şu şekilde olmalı:
```json
{
  "severity": "critical",
  "category": "T1078",
  "recommended_action": "isolate_host",
  "confidence": 0.92
}
```

Biz Pydantic ile bu formatı **zorunlu** yapacağız.

### Adım 2: `src/models/triage_result.py` Dosyası Oluştur (40 min)

```python
"""
LLM'nin triage sonucu modeli.

LLM'ye şu yönerge verilir:
"Bu alarm'ı triage et. Severity'i, MITRE ATT&CK kategori'sini, 
recommended_action'ı ve confidence'ı JSON olarak döndür."

LLM'nin döndüğü JSON bu model'e uymalı.
"""

from pydantic import BaseModel, Field
from enum import Enum

class Severity(str, Enum):
    """
    OCSF severity levels
    (Open Cybersecurity Schema Framework)
    """
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

class TriageResult(BaseModel):
    """LLM'nin triage sonucu"""
    
    severity: Severity = Field(
        ..., 
        description="Risk seviyesi (OCSF standard): low/medium/high/critical"
    )
    category: str = Field(
        ..., 
        description="MITRE ATT&CK teknik ID'si (örn: T1078, T1021, T1566)",
        pattern=r"^T\d{4}$"  # T1234 format
    )
    recommended_action: str = Field(
        ..., 
        description="Yapılması gereken aksiyon (örn: isolate_host, block_ip, monitor, investigate)",
        min_length=1,
        max_length=100
    )
    confidence: float = Field(
        ..., 
        description="LLM'nin güven seviyesi (0.0 = hiç eminç değil, 1.0 = çok eminç)",
        ge=0.0,  # greater than or equal (>=)
        le=1.0   # less than or equal (<=)
    )
    reasoning: str = Field(
        ..., 
        description="Neden bu kararı verdin (açıklama)",
        min_length=10,
        max_length=500
    )
    
    class Config:
        # JSON schema example (LLM test için)
        json_schema_extra = {
            "example": {
                "severity": "critical",
                "category": "T1078",
                "recommended_action": "isolate_host",
                "confidence": 0.92,
                "reasoning": "Mesai dışı saatte bilinmeyen IP'den admin login, hemen ardından yeni user oluşturma"
            }
        }

# MODEL KULLANIM ÖRNEĞI:
if __name__ == "__main__":
    # LLM'nin döndüğü örnek sonuç
    llm_response = {
        "severity": "critical",
        "category": "T1078",
        "recommended_action": "isolate_host",
        "confidence": 0.92,
        "reasoning": "Mesai dışı admin login + bilinmeyen IP + yeni user oluşturma = high risk"
    }
    
    # Pydantic doğrulama + parsing
    result = TriageResult(**llm_response)
    
    # Kullanım
    print(f"Severity: {result.severity}")
    print(f"Category: {result.category}")
    print(f"Action: {result.recommended_action}")
    print(f"Confidence: {result.confidence}")
```

### Adım 3: Test Yaz — `tests/test_triage_result.py` (30 min)

```python
"""
TriageResult model testi.

Test Cases:
1. Geçerli triage sonucu → başarılı
2. Yanlış Severity (invalid enum) → hata
3. Yanlış confidence (1.5) → hata
4. T1234 formatı → başarılı, T12345 → hata
5. Eksik field → hata
"""

import pytest
from src.models.triage_result import TriageResult, Severity
from pydantic import ValidationError

# TEST 1: Geçerli triage sonucu
def test_triage_result_valid():
    """LLM'nin döndüğü valid sonuç"""
    result = TriageResult(
        severity=Severity.CRITICAL,
        category="T1078",
        recommended_action="isolate_host",
        confidence=0.92,
        reasoning="Mesai dışı admin login + bilinmeyen IP"
    )
    
    assert result.severity == Severity.CRITICAL
    assert result.category == "T1078"
    assert result.confidence == 0.92

# TEST 2: Yanlış severity enum
def test_triage_result_invalid_severity():
    """Severity'de invalid değer → hata"""
    with pytest.raises(ValidationError):
        TriageResult(
            severity="very_critical",  # Invalid! Sadece low/medium/high/critical
            category="T1078",
            recommended_action="isolate_host",
            confidence=0.92,
            reasoning="test"
        )

# TEST 3: Confidence bounds
def test_triage_result_confidence_out_of_bounds():
    """Confidence 0-1 arasında değil → hata"""
    with pytest.raises(ValidationError):
        TriageResult(
            severity=Severity.HIGH,
            category="T1078",
            recommended_action="isolate_host",
            confidence=1.5,  # >1.0, Invalid!
            reasoning="test"
        )

# TEST 4: Category pattern (T1234)
def test_triage_result_category_format():
    """Category T0000 formatında olmalı"""
    # ✓ Valid
    result = TriageResult(
        severity=Severity.MEDIUM,
        category="T1566",  # Valid
        recommended_action="monitor",
        confidence=0.75,
        reasoning="Phishing attempt detected"
    )
    assert result.category == "T1566"
    
    # ✗ Invalid
    with pytest.raises(ValidationError):
        TriageResult(
            severity=Severity.MEDIUM,
            category="T12345",  # Invalid! Çok uzun
            recommended_action="monitor",
            confidence=0.75,
            reasoning="test"
        )

# TEST 5: Reasoning minimum length
def test_triage_result_reasoning_min_length():
    """Reasoning en az 10 karakter"""
    with pytest.raises(ValidationError):
        TriageResult(
            severity=Severity.LOW,
            category="T1053",
            recommended_action="monitor",
            confidence=0.5,
            reasoning="short"  # <10 karakter, Invalid!
        )

# Koş: pytest tests/test_triage_result.py -v
```

### Adım 4: Çalıştır ve Test (15 min)

```bash
# Model'i test et
python src/models/triage_result.py

# Testleri çalıştır
pytest tests/test_triage_result.py -v

# Beklenen: 5 passed ✓
```

### Commit (5 min)

```bash
git add src/models/triage_result.py tests/test_triage_result.py
git commit -m "feat: TriageResult model + tests (LLM output)"
git push origin feature/hafta-1-pydantic
```

---

## PERŞEMBE GÜNÜ: Advanced Validation + Integration Test

### Adım 1: Custom Validator Ekle (20 min)

`src/models/triage_result.py`'ye ekle:

```python
from pydantic import field_validator

# TriageResult class'ına ekle:

@field_validator("recommended_action")
@classmethod
def validate_action(cls, v: str) -> str:
    """recommended_action sadece belirli değerler olabilir"""
    valid_actions = [
        "isolate_host",
        "block_ip",
        "monitor",
        "investigate",
        "escalate",
        "dismiss"
    ]
    
    if v not in valid_actions:
        raise ValueError(f"Action '{v}' bilinmiyor. Valid: {valid_actions}")
    
    return v
```

### Adım 2: Integration Test (20 min)

`tests/test_integration_hafta1.py` oluştur:

```python
"""
Integration test: Elasticsearch → IncomingAlarm → TLM → TriageResult
"""

from src.models.incoming_alarm import IncomingAlarm
from src.models.triage_result import TriageResult, Severity

def test_workflow_valid_alarm():
    """Tam workflow: alarm → model → triage"""
    
    # 1. Elasticsearch webhook'tan gelen alarm
    webhook_payload = {
        "alert_id": "alert-001",
        "timestamp": "2025-07-27T04:00:00Z",
        "source_ip": "203.0.113.45",
        "destination_ip": "10.0.0.1",
        "user": "admin",
        "event.type": "authentication",
        "event.outcome": "success",
        "event.reason": "Valid password"
    }
    
    # 2. IncomingAlarm parse
    alarm = IncomingAlarm(**webhook_payload)
    assert alarm.user == "admin"
    
    # 3. LLM'nin sonucu (mock)
    llm_response = {
        "severity": "critical",
        "category": "T1078",
        "recommended_action": "isolate_host",
        "confidence": 0.92,
        "reasoning": "Mesai dışı admin login + bilinmeyen IP"
    }
    
    # 4. TriageResult parse
    result = TriageResult(**llm_response)
    assert result.severity == Severity.CRITICAL
    
    # 5. Çıktı
    print(f"✓ Alarm {alarm.alert_id} → Triage: {result.severity}")
```

### Adım 3: Tüm Testleri Çalıştır (10 min)

```bash
# Tüm testleri bir arada
pytest tests/ -v

# Beklenen: 15+ passed ✓
```

### Adım 4: Final Commit (5 min)

```bash
git add src/ tests/
git commit -m "feat: advanced validation + integration tests"
git push origin feature/hafta-1-pydantic
```

---

## CUMA GÜNÜ: Demo + Merge

### Demo (30 min)

Tüm ekip izler:

```bash
# 1. Kod göster
cat src/models/incoming_alarm.py

# 2. Elasticsearch mock data'sını aç
cat docs/elasticsearch_mock_data.json

# 3. Model'i çalıştır
python src/models/incoming_alarm.py

# 4. Testleri çalıştır
pytest tests/ -v

# 5. JSON parse edip print et
python << 'EOF'
from src.models.incoming_alarm import IncomingAlarm
from src.models.triage_result import TriageResult

alarm_json = {
    "alert_id": "alert-001",
    "timestamp": "2025-07-27T04:00:00Z",
    "source_ip": "203.0.113.45",
    "destination_ip": "10.0.0.1",
    "user": "admin",
    "event.type": "authentication",
    "event.outcome": "success",
    "event.reason": "Valid password"
}

alarm = IncomingAlarm(**alarm_json)
print(f"✓ Alarm: {alarm.alert_id}, User: {alarm.user}, Risk: {alarm.source_ip}")

llm_result = {
    "severity": "critical",
    "category": "T1078",
    "recommended_action": "isolate_host",
    "confidence": 0.92,
    "reasoning": "Mesai dışı admin login"
}

triage = TriageResult(**llm_result)
print(f"✓ Triage: {triage.severity}, Action: {triage.recommended_action}")
EOF
```

### Özet Document (20 min)

`docs/HAFTA_1_OZET.md` yaz:

```markdown
# Hafta 1 Özet

## Ne Öğrendik?
1. **Elasticsearch:** Log arama motoru, alarmlar webhook'tan geliyor
2. **Pydantic:** Veri doğrulama (type safety, validation)
3. **IncomingAlarm:** Elasticsearch webhook'tan gelen alarm
4. **TriageResult:** LLM'nin triage sonucu

## Ne Yaptık?
- ✓ 2 Pydantic model
- ✓ 10+ test
- ✓ Integration test
- ✓ GitHub repo

## Kilit Detay
- Field aliases: Elasticsearch'teki "event.type" → Python'da "event_type"
- Validation: Confidence 0-1, Severity enum, IP pattern
- Optional: raw_log opsiyonel, zorunlu alanlar...

## Sonra Ne?
**Hafta 2:** LangGraph StateGraph + ilk node'u yazma
```

### PR Merge (10 min)

```bash
git checkout develop
git pull
git merge feature/hafta-1-pydantic
git push origin develop

# GitHub'da PR aç, review et, merge et
```

---

## Hızlı Referans Tablo

| Gün | Yapılacak | Dosya | Commit |
|-----|-----------|-------|--------|
| **Salı** | IncomingAlarm | `incoming_alarm.py` + `test_incoming_alarm.py` | `feat: IncomingAlarm` |
| **Çarşamba** | TriageResult | `triage_result.py` + `test_triage_result.py` | `feat: TriageResult` |
| **Perşembe** | Validators + Integration | `__init__.py` + `test_integration_hafta1.py` | `feat: validation + integration` |
| **Cuma** | Demo + Merge | `HAFTA_1_OZET.md` | `docs: hafta 1 tamamlandı` |

---

## Pydantic Cheat Sheet (Referans)

```python
from pydantic import BaseModel, Field
from enum import Enum
from typing import Optional
from datetime import datetime

# 1. Zorunlu field
class Model(BaseModel):
    field: str  # Zorunlu

# 2. Opsiyonel field
class Model(BaseModel):
    field: str | None = None  # Opsiyonel

# 3. Field doğrulama
class Model(BaseModel):
    email: str = Field(..., pattern=r"^[^@]+@[^@]+$")
    age: int = Field(..., ge=0, le=150)  # 0-150 arası
    confidence: float = Field(..., ge=0.0, le=1.0)  # 0.0-1.0 arası

# 4. Enum
class Severity(str, Enum):
    LOW = "low"
    HIGH = "high"

class Model(BaseModel):
    severity: Severity

# 5. Alias (ES'de "event.type", Python'da "event_type")
class Model(BaseModel):
    event_type: str = Field(..., alias="event.type")
    
    class Config:
        populate_by_name = True  # Alias kabul et

# 6. Custom validator
from pydantic import field_validator

class Model(BaseModel):
    username: str
    
    @field_validator("username")
    @classmethod
    def validate_username(cls, v):
        if not v.isalnum():
            raise ValueError("Alphanumeric only")
        return v.lower()

# 7. Kullanım
data = {"field": "value"}
model = Model(**data)
print(model.field)
```

---

## Sorun Giderme

**Q: "Pydantic import yavaş?"**
A: Normal (first import). Şu an 0-2 saniye ≈ hızlı.

**Q: "alias tanınmıyor?"**
A: `Config` class'ında `populate_by_name = True` ekle.

**Q: "Pattern hatası?"**
A: Regex doğru mu? Test: `pip install regex-validator`

**Q: "Test çalışmıyor?"**
A: `pytest` yüklu mü? `pip install pytest`

---

## Demo Komutları (Cuma Hazırığı)

```bash
# Hızlı demo repo
cd siphai-soc

# 1. Tüm testler
pytest tests/ -v --tb=short

# 2. Coverage (kaç test override)
pytest --cov=src --cov-report=term-missing

# 3. Model'i direct çalıştır
python -m src.models.incoming_alarm

# 4. JSON → Model örneği
python -c "from src.models.incoming_alarm import IncomingAlarm; print(IncomingAlarm(alert_id='test', timestamp='2025-07-27T04:00:00Z', source_ip='192.168.1.1', destination_ip='10.0.0.1', user='admin', **{'event.type': 'auth', 'event.outcome': 'success', 'event.reason': 'ok'}))"
```
