const fs = require('fs');
const path = require('path');

const inputFile = '31-08-2025.csv';
const outputFile = 'output2.csv';

/* ==========================
   CONFIGURABLE FIELD INDEXES2
   ========================== */
// CSV columns after removing last 5 (indexes based on original CSV)
const COL_EMP_ID = 0;
const COL_NAME = 1;
const COL_DATE = 3; // YYYY-MM-DD HH:mm:ss
const COL_TIME = 3; // same field, will split date/time
const COL_ATTENDANCE_STATUS = 4;
const COL_DOOR_EVENT = 5;

// Door event keywords
const ENTRY_EVENT = 'Entry_Door1_Entrance Card Reader1';
const EXIT_EVENT = 'Exit_Door1_Entrance Card Reader1';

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
  if (timeStr === '-' || !timeStr.includes(':')) return '';
  let [h, m, s] = timeStr.split(':').map(Number);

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

function applyBusinessRules(start, end) {
  const t17 = '17:00';
  const t09 = '09:00';

  const hasStart = !!start;
  const hasEnd = !!end;

  if (hasStart && hasEnd) {
    if (toMinutes(start) > toMinutes(end)) {
      if (toMinutes(start) < toMinutes(t17)) {
        end = t17;
      } else {
        end = start;
      }
    }
  } else if (hasStart && !hasEnd) {
    if (toMinutes(start) < toMinutes(t17)) {
      end = t17;
    } else {
      end = start;
    }
  } else if (!hasStart && hasEnd) {
    if (toMinutes(end) > toMinutes(t09)) {
      start = t09;
    } else {
      start = end;
    }
  }

  return [start, end];
}

function formatDateToYMD(dateStr) {
  // Handles formats like 2025-07-01 08:31:53 or 01-Jul-2025 HH:mm:ss
  if (dateStr.includes('-') && dateStr.match(/^\d{4}-\d{2}-\d{2}/)) {
    return dateStr.split(' ')[0]; // already YYYY-MM-DD
  }
  const months = {
    Jan: '01',
    Feb: '02',
    Mar: '03',
    Apr: '04',
    May: '05',
    Jun: '06',
    Jul: '07',
    Aug: '08',
    Sep: '09',
    Oct: '10',
    Nov: '11',
    Dec: '12',
  };
  const [day, mon, yearTime] = dateStr.split('-');
  const [year, time] = yearTime.split(' ');
  return `${year}-${months[mon]}-${day.padStart(2, '0')}`;
}

/* ==========================
   MAIN PROCESSING
   ========================== */
function processCSV(inputPath, outputPath) {
  const raw = fs.readFileSync(inputPath, 'utf-8');
  const lines = raw.split(/\r?\n/).filter(isDataRow);

  const grouped = {};

  for (const line of lines) {
    const parts = line.split(',');

    const empId = parts[COL_EMP_ID].replace(/^'/, '').trim();
    if (!empId.startsWith(ALLOWED_PREFIX)) continue;

    const name = parts[COL_NAME].trim();

    const dateTimeRaw = parts[COL_DATE].trim();
    const [datePart, timePart] = dateTimeRaw.split(' ');
    const date = formatDateToYMD(datePart);
    const time = roundToNearestMinute(timePart);

    const attendanceStatus = parts[COL_ATTENDANCE_STATUS].trim();
    const doorEvent = parts[COL_DOOR_EVENT].trim();

    const key = `${empId}||${name}||${date}`;
    if (!grouped[key]) {
      grouped[key] = { empId, name, date, entries: [], exits: [] };
    }

    // Normal event check
    if (doorEvent.startsWith(ENTRY_EVENT)) {
      grouped[key].entries.push(time);
    } else if (doorEvent.startsWith(EXIT_EVENT)) {
      grouped[key].exits.push(time);
    }
    // New rule: doorEvent = '-' → use attendanceStatus
    else if (doorEvent === '-') {
      if (attendanceStatus.toLowerCase() === 'check-in') {
        grouped[key].entries.push(time);
      } else if (attendanceStatus.toLowerCase() === 'check-out') {
        grouped[key].exits.push(time);
      }
    }
  }

  let outputRows = [];

  for (const key in grouped) {
    const { empId, name, date, entries, exits } = grouped[key];

    const startTime = entries.length ? entries[0] : '';
    const endTime = exits.length ? exits[exits.length - 1] : '';

    const [finalStart, finalEnd] = applyBusinessRules(startTime, endTime);
    const totalHours =
      finalStart && finalEnd ? formatTimeToHours(finalStart, finalEnd) : '';

    outputRows.push([empId, name, date, finalStart, finalEnd, totalHours]);
  }

  // Sort
  outputRows.sort((a, b) => {
    if (a[0] === b[0]) return a[2].localeCompare(b[2]);
    return a[0].localeCompare(b[0]);
  });

  const csvOutput = outputRows.map((row) => row.join(',')).join('\n');
  fs.writeFileSync(outputPath, csvOutput, 'utf-8');

  console.log(`✅ Processed and saved to ${outputPath}`);
}

processCSV(
  path.resolve(__dirname, inputFile),
  path.resolve(__dirname, outputFile)
);
