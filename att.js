const fs = require('fs');
const path = require('path');

const inputFile = '31-10-25.csv';
const outputFile = '03-11-25.csv';

/* ==========================
   CONFIGURABLE FIELD INDEXES
   ========================== */
const COL_EMP_ID = 0;
const COL_NAME = 1;
const COL_DATE = 3;
const COL_ATTENDANCE_STATUS = 4;
const COL_DOOR_EVENT = 5;

// Allowed Employee ID prefix
const ALLOWED_PREFIX = 'EMP';

/* ==========================
   HELPER FUNCTIONS
   ========================== */
function isDataRow(line) {
  return (
    line.trim().startsWith("'") &&
    line.includes(',') &&
    !line.includes('Check-In Time:')
  );
}

function roundToNearestMinute(timeStr) {
  if (!timeStr || !timeStr.includes(':')) return '';
  const parts = timeStr.split(':').map(Number);
  let [h, m, s] = [parts[0], parts[1], parts[2] || 0];

  if (s >= 30) {
    m += 1;
    if (m === 60) {
      m = 0;
      h = (h + 1) % 24;
    }
  }

  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function formatTimeToHours(start, end) {
  const startMin = toMinutes(start);
  const endMin = toMinutes(end);
  const diff = endMin - startMin;
  return diff > 0 ? (diff / 60).toFixed(2) : '';
}

function formatDateToYMD(dateStr) {
  if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;
  if (dateStr.match(/^\d{2}-\d{2}-\d{4}$/)) {
    const [day, month, year] = dateStr.split('-');
    return `${year}-${month}-${day}`;
  }

  const months = {
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
    Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
  };
  const [day, mon, yearTime] = dateStr.split('-');
  const [year] = yearTime.split(' ');
  return `${year}-${months[mon]}-${day.padStart(2, '0')}`;
}

/* ==========================
   MAIN PROCESSING
   ========================== */
function processCSV(inputPath, outputPath) {
  const raw = fs.readFileSync(inputPath, 'utf-8');
  let lines = raw.split(/\r?\n/).filter(isDataRow);

  const grouped = {};

  for (const line of lines) {
    const parts = line.split(',');

    const empId = parts[COL_EMP_ID].replace(/^'/, '').trim();
    if (!empId.startsWith(ALLOWED_PREFIX)) continue;

    const name = parts[COL_NAME].trim();
    const dateTimeRaw = parts[COL_DATE].trim();

    let datePart = '';
    let timePart = '';

    const dtParts = dateTimeRaw.split(' ');
    if (dtParts.length >= 2) {
      datePart = dtParts[0];
      timePart = dtParts[1].split(':').slice(0, 2).join(':');
    } else {
      datePart = dtParts[0];
      timePart = '';
    }

    const date = formatDateToYMD(datePart);
    const time = roundToNearestMinute(timePart);

    const key = `${empId}||${name}||${date}`;
    if (!grouped[key]) grouped[key] = { empId, name, date, times: [] };

    if (time) grouped[key].times.push(time);
  }

  const outputRows = [];

  for (const key in grouped) {
    const { empId, name, date, times } = grouped[key];

    if (times.length === 0) continue;

    // ✅ Sort times chronologically
    times.sort((a, b) => toMinutes(a) - toMinutes(b));

    let startTime = '';
    let endTime = '';

    if (times.length > 1) {
      // multiple times: first = entry, last = exit
      startTime = times[0];
      endTime = times[times.length - 1];
    } else {
      // single time: use 12 PM logic
      const t = times[0];
      const noon = toMinutes('12:00');
      const tMin = toMinutes(t);

      if (tMin >= noon) {
        // after 12 → entry 9:00, exit = that time
        startTime = '09:00';
        endTime = t;
      } else {
        // before 12 → entry = that time, exit = 17:00
        startTime = t;
        endTime = '17:00';
      }
    }

    const totalHours = formatTimeToHours(startTime, endTime);
    outputRows.push([empId, name, date, startTime, endTime, totalHours]);
  }

  // sort by name and date
  outputRows.sort((a, b) =>
    a[1] === b[1] ? a[2].localeCompare(b[2]) : a[1].localeCompare(b[1])
  );

  const csvOutput = outputRows.map((row) => row.join(',')).join('\n');
  fs.writeFileSync(outputPath, csvOutput, 'utf-8');
  console.log(`✅ Processed and saved to ${outputPath}`);
}

processCSV(
  path.resolve(__dirname, inputFile),
  path.resolve(__dirname, outputFile)
);
