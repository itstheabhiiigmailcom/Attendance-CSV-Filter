# Attendance Log Processor

This Node.js script processes raw CSV attendance logs (exported from an access control system) and generates a **cleaned summary CSV** with daily entry, exit, and total working hours for each employee.

---

## 📌 Features
- Reads raw CSV attendance logs.
- Filters only valid employee records (employee IDs starting with `EMP`).
- Normalizes multiple date formats (`YYYY-MM-DD`, `DD-MM-YYYY`, `DD-MMM-YYYY`).
- Rounds time to the nearest minute.
- Groups records by **Employee + Date**.
- Identifies:
  - **Earliest entry time** (first Check-In / Entry event).
  - **Latest exit time** (last Check-Out / Exit event).
- Applies business rules:
  - Missing exit → assumes `17:00` or same as entry.
  - Missing entry → assumes `09:00` or same as exit.
  - Handles cases where entry > exit.
- Calculates **total hours worked** (difference between entry and exit).
- Sorts:
  - Input data by `Name + Date-Time`.
  - Final output by `Name + Date`.
- Exports a final CSV with:




---

## 📂 Example Input (raw log)
```csv
'EMP001,John Doe,Redant Tech,2025-09-30 09:11:12,None,Entry_Door1_Entrance Card Reader1,-,Original Records,-,-,-
'EMP001,John Doe,Redant Tech,2025-09-30 16:58:35,None,Exit_Door1_Entrance Card Reader1,-,Original Records,-,-,-
'EMP002,Alice Smith,Redant Tech,2025-09-30 08:55:40,Check-In,-,-,Original Records,-,-,-
'EMP002,Alice Smith,Redant Tech,2025-09-30 17:03:22,Check-Out,-,-,Original Records,-,-,-


## 📂 Example OUTPUT

EMP001,John Doe,2025-09-30,09:11,16:59,7.80
EMP002,Alice Smith,2025-09-30,08:56,17:03,8.12
