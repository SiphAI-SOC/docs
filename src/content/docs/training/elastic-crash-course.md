---
title: elastic-crash-course
---

# Elasticsearch Crash Course — Pazartesi 90 dakika (Tüm Ekip)

**Hedef:** Elasticsearch'i anlamak, alarmların nereden geldiğini bilmek, Pydantic model tasarlamaya hazır olmak.

**Zaman:** 90 dakika, 5 bölüm

---

## BÖLÜM 1: Elasticsearch Nedir? (15 dakika)

### Tanım
Elasticsearch = **çok hızlı arama motoru** + **log yöneticisi**

Benzetme:
- Google → web sayfaları arar
- Elasticsearch → **kendi sunucularındaki logları** arar (security events, user actions, sistem hataları)

### Neden Lazım?
Siz sahibi olduğunuz sunucularda:
- Günde **milyonlarca event** oluşuyor (user login, file access, network traffic, vb.)
- Hepsini masaüstü veritabanına yazmak imkansız
- Elasticsearch bunu **1 saniyede** sorgulayabiliyor

### Örnek
```
14:30 — Sunucu A'da user "admin" login yaptı
14:31 — Sunucu B'de 1000 failed login attempts
14:32 — Sunucu C'de file "passwords.txt" açıldı

Elasticsearch içinde tümü tutuluyor.
Siz sorgularsınız: "Mesai dışında admin login" → 0.5 saniyede cevap
```

### Elasticsearch Kullanan Yerler
- Netflix (izleme logları)
- Spotify (müzik dinleme logları)
- GitHub (commit logları)
- Bankalar (transaction logs)
- **Bizim SKY LAB** (security events)

---

## BÖLÜM 2: Veriler Elasticsearch'e Nasıl Geliyor? (15 dakika)

### Akış (Pipeline)

```
┌─────────────────────────────────────┐
│ Sunucular (Linux, Windows, macOS)   │
│ ├─ Login attempts (SSH, RDP)        │
│ ├─ File access (who touched what)   │
│ ├─ Network traffic (who talked to)  │
│ └─ Application errors               │
└────────┬────────────────────────────┘
         │ (Elastic Agent toplayıcı)
         ▼
┌─────────────────────────────────────┐
│ Elasticsearch (mega database)        │
│ ├─ Index: security-logs-2025-07     │
│ ├─ Index: system-logs-2025-07       │
│ └─ Index: application-logs-2025-07  │
└────────┬────────────────────────────┘
         │ (Sorgu + Detection Rules)
         ▼
┌─────────────────────────────────────┐
│ Detection Rules                     │
│ "Mesai dışı admin login" kuralı     │
│ "1000+ failed login" kuralı         │
│ "File passwords.txt opened" kuralı  │
└────────┬────────────────────────────┘
         │ (Alert oluştur)
         ▼
┌─────────────────────────────────────┐
│ Webhook → Bizim Python Kodu         │
│ POST http://localhost:8000/alarm    │
└─────────────────────────────────────┘
```

### Elastic Agent Nedir?
- Sunucuda çalışan küçük program
- Logları toplayıp Elasticsearch'e gönderiyor
- Hafif, çok CPU/bellek kullanmıyor

### Örnek Akış
```
Sunucu A'da:
  04:00 UTC → admin kullanıcı login yaptı
  ↓
  Elastic Agent bunu yakaladı
  ↓
  Elasticsearch'e gönderdi
  ↓
  Detection Rule çalıştı: "Mesai dışı admin login!"
  ↓
  Alert oluştu
  ↓
  Bizim webhook'a POST atıldı
  ↓
  Python kodumuz çalıştı, triage etti
```

---

## BÖLÜM 3: Temel Kavramlar — Index, Document, Field (20 dakika)

### 1. Index (Tablo / Veritabanı)
Örn: `security-logs-2025-07`

Benzetme:
- SQL: "users" tablosu
- Elasticsearch: "security-logs-2025-07" index'i

**Neden tarih var?** Eski logları silmek için. 30 gün önceki loglar → sil.

### 2. Document (Satır / Record)
Bir **login event** = bir document

Örnek:
```json
{
  "_id": "abc123",
  "timestamp": "2025-07-27T04:00:00Z",
  "source_ip": "203.0.113.45",
  "destination_ip": "10.0.0.1",
  "user": "admin",
  "event.type": "authentication",
  "event.outcome": "success",
  "event.reason": "Valid password"
}
```

Elasticsearch'te **milyonlar** bu şekilde tutuluyor.

### 3. Field (Kolon)
Bir document'ın her bir parçası:

| Field | Değer | Tip |
|-------|-------|-----|
| `timestamp` | 2025-07-27T04:00:00Z | DateTime |
| `source_ip` | 203.0.113.45 | String (IP) |
| `user` | admin | String |
| `event.type` | authentication | String |
| `event.outcome` | success | String |

### Elasticsearch vs SQL Karşılaştırma
```
SQL:
┌─────────┬──────────┬──────────┬──────┐
│ user    │ timestamp│ event.type│ outcome │
├─────────┼──────────┼──────────┼──────┤
│ admin   │ 04:00:00 │ auth     │ success│
│ employee│ 10:30:00 │ auth     │ success│
└─────────┴──────────┴──────────┴──────┘

Elasticsearch (JSON):
[
  {
    "user": "admin",
    "timestamp": "04:00:00",
    "event.type": "authentication",
    "event.outcome": "success"
  },
  {
    "user": "employee",
    "timestamp": "10:30:00",
    "event.type": "authentication",
    "event.outcome": "success"
  }
]
```

---

## BÖLÜM 4: Detection Rules — Alarm Tetikleme (20 dakika)

### Kural Nasıl Yazılır?

**Kural:** "Mesai dışında admin login"

```
IF:
  - event.type = "authentication"
  - event.outcome = "success"
  - user = "admin"
  - hour_of_day IN [0, 1, 2, 3, 4, 5, 6]  (00:00 - 06:00)
THEN:
  - Alert oluştur
  - Webhook çağır
```

**Elasticsearch Query Language (KQL):**
```
event.type : "authentication" AND 
event.outcome : "success" AND 
user : "admin" AND 
(hour_of_day : 0 OR hour_of_day : 1 OR hour_of_day : 2 OR 
 hour_of_day : 3 OR hour_of_day : 4 OR hour_of_day : 5 OR 
 hour_of_day : 6)
```

### Başka Kural Örnekleri

**Kural 2: "10+ başarısız login 5 dakika içinde"**
```
event.type : "authentication" AND 
event.outcome : "failure"
→ Last 5 minutes'da 10+ olay
```

**Kural 3: "Yeni file oluşturma /etc dizininde"**
```
event.type : "file" AND 
event.action : "create" AND 
file.path : "/etc/*"
```

### Alert = Webhook POST
Kural tetiklenince:
```
POST http://localhost:8000/webhook
Content-Type: application/json

{
  "alert_id": "alert-12345",
  "alert_name": "Mesai dışı admin login",
  "timestamp": "2025-07-27T04:00:00Z",
  "rule_triggered_at": "2025-07-27T04:00:05Z",
  "matched_documents": [
    {
      "user": "admin",
      "source_ip": "203.0.113.45",
      "timestamp": "2025-07-27T04:00:00Z",
      "event.type": "authentication",
      "event.outcome": "success"
    }
  ]
}
```

**Bizim Python kodumuz** bu POST'u alıyor.

---

## BÖLÜM 5: Bizim Pydantic Modeli (20 dakika)

### Elasticsearch → Pydantic Model

Elasticsearch webhook'tan gelen JSON:
```json
{
  "alert_id": "alert-12345",
  "timestamp": "2025-07-27T04:00:00Z",
  "user": "admin",
  "source_ip": "203.0.113.45",
  "event.type": "authentication",
  "event.outcome": "success"
}
```

Biz Pydantic'e diyoruz: "Bu JSON her zaman bu field'ları içermeli"

```python
from pydantic import BaseModel, Field
from datetime import datetime

class IncomingAlarm(BaseModel):
    """Elasticsearch webhook'tan gelen alarm"""
    
    alert_id: str = Field(..., description="Unique alarm ID")
    timestamp: datetime = Field(..., description="Event zamanı")
    user: str = Field(..., description="Etkilenen user")
    source_ip: str = Field(..., description="Saldırgan IP'si")
    event_type: str = Field(..., alias="event.type")  # ES'de "event.type"
    event_outcome: str = Field(..., alias="event.outcome")  # ES'de "event.outcome"
```

### Neden Pydantic?
✅ Otomatik validation
✅ Type safety (type hints)
✅ Field mapping (alias)
✅ JSON parsing → Python object

### Test
```python
webhook_data = {
    "alert_id": "alert-12345",
    "timestamp": "2025-07-27T04:00:00Z",
    "user": "admin",
    "source_ip": "203.0.113.45",
    "event.type": "authentication",
    "event.outcome": "success"
}

# Pydantic doğruluyor
alarm = IncomingAlarm(**webhook_data)
print(alarm.user)  # "admin"
print(alarm.source_ip)  # "203.0.113.45"
```

---

## Quiz (Kendi Kendinizi Test Et)

1. **Elasticsearch nedir?** → Cevap: Hızlı log arama motoru
2. **Index nedir?** → Cevap: Veritabanı tablosu gibi
3. **Document nedir?** → Cevap: Bir satır (bir login event)
4. **Detection Rule ne işe yarar?** → Cevap: Kuralı algılar, alert oluşturur, webhook çağırır
5. **IncomingAlarm Pydantic model'i ne işe yarar?** → Cevap: Webhook JSON'u doğrular ve Python objesine çevirir

---

## Sonra Ne?

✅ Bu 90 dakika sonra, ekip "Elasticsearch'ten alarm geliyor" mantığını anlıyor

⬇️ Salı günü: Agent devs `IncomingAlarm` model'ini Elasticsearch mock data ile yazıyor

⬇️ Çarşamba: SOC ekip Elasticsearch kurallarını tasarlamaya başlıyor
