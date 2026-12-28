// Writes src/environments/electricity-bills.ts for the dev server: the private test copy from
// scripts/data-fix/electricity-bills.json, or null (use Firestore) when there is no such file.
// Both files are git-ignored, and only the development build uses the result (see angular.json).
const fs = require('fs');
const path = require('path');

const source = path.join(__dirname, 'data-fix', 'electricity-bills.json');
const outFile = path.join(__dirname, '..', 'src', 'environments', 'electricity-bills.ts');

function fail(message) {
  console.error(`electricity-bills.json: ${message}`);
  process.exit(1);
}

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

let bills = null;
if (fs.existsSync(source)) {
  try {
    bills = JSON.parse(fs.readFileSync(source, 'utf8'));
  } catch (error) {
    fail(error.message);
  }
  if (!Array.isArray(bills)) fail('expected a list of bills');
  bills = bills
    .map((bill, index) => {
      const row = `row ${index + 1}`;
      if (!isDate(bill.from) || !isDate(bill.to)) fail(`${row} has a date that isn't YYYY-MM-DD`);
      if (bill.to < bill.from) fail(`${row} ends before it starts`);
      if (!(bill.kwh > 0)) fail(`${row} needs a kWh above 0`);
      return { id: `bill-${bill.from}`, ...bill };
    })
    .sort((a, b) => a.from.localeCompare(b.from));
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(
  outFile,
  `import { ElectricityBill } from '../app/models/electricity.model';\n\n` +
    `export const LOCAL_BILLS: ElectricityBill[] | null = ${JSON.stringify(bills, null, 2)};\n`,
  'utf8',
);
