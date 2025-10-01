const fs = require('fs');
const path = require('path');

const inputFile = '30-09-2025.csv';
const outputFile = 'output3.csv';

/* ==========================
   CONFIGURABLE FIELD INDEXES
   ========================== */
const COL_EMP_ID = 0;
const COL_NAME = 1;
const COL_DATE = 3; // Date-time field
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

function applyBusinessRules(start, end) {
  const t17 = '17:00';
  const t09 = '09:00';

  const hasStart = !!start;
  const hasEnd = !!end;

  if (hasStart && hasEnd) {
    if (toMinutes(start) > toMinutes(end)) {
      end = toMinutes(start) < toMinutes(t17) ? t17 : start;
    }
  } else if (hasStart && !hasEnd) {
    end = toMinutes(start) < toMinutes(t17) ? t17 : start;
  } else if (!hasStart && hasEnd) {
    start = toMinutes(end) > toMinutes(t09) ? t09 : end;
  }

  return [start, end];
}

function formatDateToYMD(dateStr) {
  // Case 1: YYYY-MM-DD
  if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return dateStr;

  // Case 2: DD-MM-YYYY
  if (dateStr.match(/^\d{2}-\d{2}-\d{4}$/)) {
    const [day, month, year] = dateStr.split('-');
    return `${year}-${month}-${day}`;
  }

  // Case 3: DD-MMM-YYYY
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

  // ✅ CHANGE 1: Sort input lines by Name + DateTime before grouping
  lines.sort((a, b) => {
    const pa = a.split(',');
    const pb = b.split(',');

    const nameA = pa[COL_NAME].trim();
    const nameB = pb[COL_NAME].trim();
    if (nameA !== nameB) return nameA.localeCompare(nameB);

    const dateA = pa[COL_DATE].trim();
    const dateB = pb[COL_DATE].trim();
    return dateA.localeCompare(dateB);
  });

  const grouped = {};

  for (const line of lines) {
    const parts = line.split(',');

    const empId = parts[COL_EMP_ID].replace(/^'/, '').trim();
    if (!empId.startsWith(ALLOWED_PREFIX)) continue;

    const name = parts[COL_NAME].trim();
    const dateTimeRaw = parts[COL_DATE].trim();

    // Robust date-time parsing
    let datePart = '';
    let timePart = '';

    const dtParts = dateTimeRaw.split(' ');
    if (dtParts.length >= 2) {
      datePart = dtParts[0];
      timePart = dtParts[1].split(':').slice(0, 2).join(':'); // take HH:mm
    } else {
      datePart = dtParts[0];
      timePart = '';
    }

    const date = formatDateToYMD(datePart);
    const time = roundToNearestMinute(timePart);

    const attendanceStatus = parts[COL_ATTENDANCE_STATUS].trim();
    const doorEvent = parts[COL_DOOR_EVENT].trim();

    const key = `${empId}||${name}||${date}`;
    if (!grouped[key]) grouped[key] = { empId, name, date, entries: [], exits: [] };

    // Event handling
    if (doorEvent.startsWith(ENTRY_EVENT)) grouped[key].entries.push(time);
    else if (doorEvent.startsWith(EXIT_EVENT)) grouped[key].exits.push(time);
    else if (doorEvent === '-') {
      if (attendanceStatus.toLowerCase() === 'check-in') grouped[key].entries.push(time);
      else if (attendanceStatus.toLowerCase() === 'check-out') grouped[key].exits.push(time);
    }
  }

  let outputRows = [];

  for (const key in grouped) {
    const { empId, name, date, entries, exits } = grouped[key];

    // ✅ CHANGE 2: Pick earliest entry and latest exit
    const startTime = entries.length ? entries.reduce((a, b) => (toMinutes(a) < toMinutes(b) ? a : b)) : '';
    const endTime = exits.length ? exits.reduce((a, b) => (toMinutes(a) > toMinutes(b) ? a : b)) : '';

    const [finalStart, finalEnd] = applyBusinessRules(startTime, endTime);
    const totalHours = finalStart && finalEnd ? formatTimeToHours(finalStart, finalEnd) : '';
    outputRows.push([empId, name, date, finalStart, finalEnd, totalHours]);
  }

  // ✅ CHANGE 3: Sort output rows by Name then Date
  outputRows.sort((a, b) => (a[1] === b[1] ? a[2].localeCompare(b[2]) : a[1].localeCompare(b[1])));

  const csvOutput = outputRows.map((row) => row.join(',')).join('\n');
  fs.writeFileSync(outputPath, csvOutput, 'utf-8');

  console.log(`✅ Processed and saved to ${outputPath}`);
}

processCSV(
  path.resolve(__dirname, inputFile),
  path.resolve(__dirname, outputFile)
);
