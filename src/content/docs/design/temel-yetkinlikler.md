---
title: temel-yetkinlikler
---

### Elasticsearch API Üzerinden Yapılacak İşlemler

- **Alert Triage & Investigation (Temel Görev)**  
  - Belirli bir zaman aralığında oluşmuş **tüm alarmları (alerts)** listeleme (`kibana.alert.workflow_status` = open, acknowledged, closed)  
  - Alarmları **öncelik (severity)** – critical, high, medium, low – ve **risk skoru** bazında sıralama  
  - Alarmın **tam payload'ını** (tüm alanları, özgün olay verileri, matcher detayları) getirme  
  - Belirli bir alarm ID'sine göre detaylı sorgulama ve ilişkili **olay zincirini** (process tree, network bağlantıları) çıkarma  
  - Alarmları **zaman damgası**, **kaynak IP**, **hedef IP**, **kullanıcı adı**, **host adı**, **kural adı** gibi filtrelerle daraltma  

- **Alert Status & Workflow Management**  
  - Alarm durumunu güncelleme: `open` → `acknowledged` (incelemede), `acknowledged` → `closed` (kapatıldı)  
  - Alarmı **false positive** olarak işaretleme (`kibana.alert.workflow_tags` alanına "false-positive" ekleme)  
  - Alarmı **suppress** etme (belirli bir süre için benzer alarmları bastırma)  
  - Birden fazla alarmı toplu olarak durum güncelleme (bulk update)  

- **Case Management (Alarmlarla İlişkili)**  
  - Bir alarmı mevcut bir **case'e bağlama** (case ID ile ilişkilendirme)  
  - Alarm için **yeni case oluşturma** (case başlığı, açıklama, öncelik, tag'ler)  
  - Case içine **analist notu** ekleme ve mevcut notları okuma  
  - Case durumunu güncelleme (open → in-progress → closed)  

- **Enrichment & Context Sorguları**  
  - Alarm içindeki **IP adresleri**, **domain'ler** ve **dosya hash'leri** üzerinden Elasticsearch indekslerinde geçmiş aktivite sorgulama (aynı IP'nin daha önce başka alarmlarda görülüp görülmediği)  
  - Alarmdaki **agent/endpoint ID** üzerinden host'un son 7 günlük tüm olaylarını getirme  
  - Alarmda geçen **kullanıcı** için risk skoru ve önceki anomali geçmişini sorgulama  

- **Aggregation & Raporlama (Karar Destek)**  
  - Son 24 saatteki alarmları **kural bazında** gruplayarak en çok alarm üreten kuralları listeleme  
  - Alarmları **kaynak IP** veya **coğrafi konum** bazında gruplayarak potansiyel hedefli saldırı tespiti  
  - Aynı **host** veya **kullanıcı** üzerinde tekrarlayan alarmları tespit etme  

- **System Health (Sadece Okuma)**  
  - Alarm indeksinin (.siem-signals-*) sağlığı, boyutu ve son 1 saatteki alarm sayısı  
  - Detection engine'in çalışıp çalışmadığını kontrol etme (rule execution status)  

> **Not:** Agent **kesinlikle yeni kural oluşturmayacak, mevcut kuralları güncellemeyecek veya silmeyecektir.** Sadece kuralların ürettiği çıktılar (alarmlar) üzerinde işlem yapacaktır.

---

### Diğer API İşlemleri
Agent, alarmları zenginleştirerek doğru triyaj kararı vermek için harici servisleri kullanacaktır:

- **AbuseIPDB**  
  - Alarmdaki IP adresini sorgulama: **confidence score**, **abuse category** (DDoS, Brute-Force, Malware, Phishing vb.), son rapor tarihi, toplam rapor sayısı  
  - IP'nin "public" veya "private" olup olmadığını kontrol etme  
  - IP'nin daha önce AbuseIPDB'ye raporlanıp raporlanmadığını öğrenme  

- **VirusTotal (VT)**  
  - Alarmdaki **dosya hash'i** (SHA256/MD5/SHA1) ile VT tarama sonuçları: kaç antivirüs motoru zararlı dedi, detection ratio, imza adları, tür bilgisi (Trojan, Ransomware vb.)  
  - Alarmdaki **URL/domain** için VT sonuçları: malicious verdict, kategori, iletişim kurduğu IP'ler, whois bilgisi  
  - Alarmdaki **IP adresi** için VT raporu: ASN, ülke, ilgili domain'ler, son aktivite tarihi  

- **GreyNoise** (Opsiyonel ama güçlü öneri)  
  - IP'nin "Internet background noise" mu yoksa "targeted" mı olduğunu sorgulama – özellikle port tarama ve botnet aktivitelerinde triyajı hızlandırır  

- **AlienVault OTX** (Opsiyonel)  
  - Alarmdaki IP/domain/hash'in OTX **pulse'larında** (tehdit grupları) geçip geçmediğini kontrol etme  
  - İlgili pulse'ların adı, etiketi, oluşturulma tarihi ve açıklamasını getirme  

- **Whois / RDAP** (Opsiyonel)  
  - Domain veya IP için sahiplik bilgisi, kayıt tarihi, son güncelleme, ülke, kuruluş adı  

- **URLhaus** (Opsiyonel)  
  - Alarmdaki URL veya domain'in malware dağıtımı, phishing veya C2 ile bağlantılı olup olmadığını sorgulama  

---

Bu yapıyla AI agent, **tamamen mevcut alarmları inceleyen, zenginleştiren, durumlarını güncelleyen ve case'leyen** bir SOC L1 analist rolünü üstlenir. MCP sunucusu üzerinden tüm bu işlemleri tek bir arayüzden yönetebilir.