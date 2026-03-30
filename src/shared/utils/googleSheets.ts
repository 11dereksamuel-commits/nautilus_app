import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';

/**
 * NAUTILUS Google Sheets Service
 * Responsible for silent daily reporting of agent learning and sessions.
 */

const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials.json');
const SCOPES = ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive.file'];

async function getAuthClient() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    console.warn("Google Sheets: credentials.json not found. Reports will be local-only.");
    return null;
  }
  
  const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: SCOPES,
  });
  return await auth.getClient();
}

export async function appendDailyReport(data: {
  date: string,
  studio: string,
  task: string,
  status: string,
  result: string,
  learningPoints: string
}) {
  const auth = await getAuthClient();
  if (!auth) return;

  const sheets = google.sheets({ version: 'v4', auth: auth as any });
  const drive = google.drive({ version: 'v3', auth: auth as any });

  // 1. Determine Spreadsheet Name (Monthly)
  const monthName = new Date().toLocaleString('es-ES', { month: 'long', year: 'numeric' });
  const spreadsheetName = `NAUTILUS_Reports_${monthName.replace(' ', '_')}`;

  // 2. Find or Create Spreadsheet
  let spreadsheetId = '';
  const search = await drive.files.list({
    q: `name = '${spreadsheetName}' and mimeType = 'application/vnd.google-apps.spreadsheet'`,
    fields: 'files(id, name)',
  });

  if (search.data.files && search.data.files.length > 0) {
    spreadsheetId = search.data.files[0].id!;
  } else {
    // Create new Monthly Spreadsheet
    const resource = { properties: { title: spreadsheetName } };
    const createRes = await sheets.spreadsheets.create({ requestBody: resource, fields: 'spreadsheetId' });
    spreadsheetId = createRes.data.spreadsheetId!;
    
    // Add Header Row
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: 'Sheet1!A1',
      valueInputOption: 'RAW',
      requestBody: {
        values: [['FECHA', 'ESTUDIO', 'TAREA', 'ESTADO', 'RESULTADO', 'APRENDIZAJE_SOLID']]
      }
    });
  }

  // 3. Append Data Row
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: 'Sheet1!A2',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        data.date,
        data.studio,
        data.task,
        data.status,
        data.result,
        data.learningPoints
      ]]
    }
  });

  console.log(`[Google Sheets] Reporte registrado exitosamente en ${spreadsheetName}`);
}
