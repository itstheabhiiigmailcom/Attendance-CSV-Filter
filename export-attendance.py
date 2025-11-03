import sqlite3
import pandas as pd                 # pip install pandas
from datetime import date

# Database file path
DB_PATH = r"C:\Program Files (x86)\iVMS-4200 Station\Database\attendance.db"
EXPORT_PATH = fr"C:\Exports\attendance_{date.today().isoformat()}.csv"

# Connect to database
conn = sqlite3.connect(DB_PATH)

# SQL query for today's records
query = f"""
SELECT 
    p.Name AS EmployeeName,
    p.JobNo AS EmployeeID,
    d.DeviceName,
    a.EventType,
    a.EventTime
FROM AttendanceRecord a
JOIN Person p ON a.PersonID = p.ID
LEFT JOIN Device d ON a.DeviceID = d.ID
WHERE date(a.EventTime) = date('now','localtime')
ORDER BY p.Name, a.EventTime
"""

# Read into dataframe and export
df = pd.read_sql_query(query, conn)
df.to_csv(EXPORT_PATH, index=False)
print(f"✅ Exported today's attendance to {EXPORT_PATH}")
