---
title: Basic Capabilities
---

### Operations to Perform via the Elasticsearch API

- **Alert Triage & Investigation (Core Task)**
  - List **all alerts** that occurred within a specific time range (`kibana.alert.workflow_status` = open, acknowledged, closed)
  - Sort alerts by **priority (severity)** – critical, high, medium, low – and **risk score**
  - Fetch the alert's **full payload** (all fields, original event data, matcher details)
  - Query in detail by a specific alert ID and extract the related **event chain** (process tree, network connections)
  - Narrow alerts with filters such as **timestamp**, **source IP**, **destination IP**, **username**, **host name**, **rule name**

- **Alert Status & Workflow Management**
  - Update alert status: `open` → `acknowledged` (under investigation), `acknowledged` → `closed` (closed)
  - Mark an alert as **false positive** (add "false-positive" to the `kibana.alert.workflow_tags` field)
  - **Suppress** an alert (suppress similar alerts for a specific period)
  - Bulk update the status of multiple alerts

- **Case Management (Related to Alerts)**
  - Attach an alert to an existing **case** (associate by case ID)
  - **Create a new case** for an alert (case title, description, priority, tags)
  - Add an **analyst note** to a case and read existing notes
  - Update case status (open → in-progress → closed)

- **Enrichment & Context Queries**
  - Query historical activity in Elasticsearch indices for **IP addresses**, **domains** and **file hashes** found in the alert (whether the same IP was seen in other alerts before)
  - Fetch all events of a host over the last 7 days via the **agent/endpoint ID** in the alert
  - Query the risk score and previous anomaly history for the **user** mentioned in the alert

- **Aggregation & Reporting (Decision Support)**
  - Group alerts from the last 24 hours **by rule** and list the rules producing the most alerts
  - Group alerts by **source IP** or **geographic location** to detect potential targeted attacks
  - Detect recurring alerts on the same **host** or **user**

- **System Health (Read Only)**
  - Health, size and alert count of the alert index (.siem-signals-*) over the last hour
  - Check whether the detection engine is running (rule execution status)

> **Note:** The agent will **never create new rules, nor update or delete existing rules.** It will only operate on the outputs (alerts) produced by the rules.

---

### Other API Operations
The agent will use external services to enrich alerts and make correct triage decisions:

- **AbuseIPDB**
  - Query the IP address in the alert: **confidence score**, **abuse category** (DDoS, Brute-Force, Malware, Phishing, etc.), last report date, total report count
  - Check whether the IP is "public" or "private"
  - Learn whether the IP has been reported to AbuseIPDB before

- **VirusTotal (VT)**
  - VT scan results for the **file hash** in the alert (SHA256/MD5/SHA1): how many antivirus engines flagged it malicious, detection ratio, signature names, type info (Trojan, Ransomware, etc.)
  - VT results for the **URL/domain** in the alert: malicious verdict, category, IPs it communicated with, whois info
  - VT report for the **IP address** in the alert: ASN, country, related domains, last activity date

- **GreyNoise** (Optional but strong recommendation)
  - Query whether an IP is "Internet background noise" or "targeted" – especially speeds up triage in port scanning and botnet activity

- **AlienVault OTX** (Optional)
  - Check whether the IP/domain/hash in the alert appears in OTX **pulses** (threat groups)
  - Fetch the name, label, creation date and description of the related pulses

- **Whois / RDAP** (Optional)
  - Ownership info, registration date, last update, country, organization name for a domain or IP

- **URLhaus** (Optional)
  - Query whether the URL or domain in the alert is linked to malware distribution, phishing or C2

---

With this structure, the AI agent takes on the role of a SOC L1 analyst that **fully reviews existing alerts, enriches them, updates their statuses and cases them**. All these operations can be managed through a single interface via the MCP server.
