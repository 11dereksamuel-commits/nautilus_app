import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

const SCOPES = ['https://www.googleapis.com/auth/drive'];
const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials.json');
const TOKEN_PATH = path.join(process.cwd(), 'token.json');

export async function getDriveService() {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        throw new Error("No se encontró credentials.json en la raíz del proyecto.");
    }

    const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

    if (!fs.existsSync(TOKEN_PATH)) {
        throw new Error("No se encontró token.json. Corre el flujo de autenticación primero.");
    }

    oAuth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf-8')));
    return google.drive({ version: 'v3', auth: oAuth2Client });
}

export async function findFileOrFolder(name: string, parentId?: string, isFolder: boolean = false) {
    const drive = await getDriveService();
    const mimeTypeQuery = isFolder 
        ? "mimeType='application/vnd.google-apps.folder'" 
        : "mimeType!='application/vnd.google-apps.folder'";
    
    let query = `name='${name}' and ${mimeTypeQuery} and trashed=false`;
    if (parentId) query += ` and '${parentId}' in parents`;

    const res = await drive.files.list({
        q: query,
        spaces: 'drive',
        fields: 'files(id, name)',
        pageSize: 1
    });

    return res.data.files?.[0]?.id || null;
}

export async function getOrCreateFolder(name: string, parentId?: string) {
    const existingId = await findFileOrFolder(name, parentId, true);
    if (existingId) return existingId;

    const drive = await getDriveService();
    const fileMetadata: any = {
        name,
        mimeType: 'application/vnd.google-apps.folder'
    };
    if (parentId) fileMetadata.parents = [parentId];

    const file = await drive.files.create({
        requestBody: fileMetadata,
        fields: 'id'
    });
    return file.data.id!;
}

export async function writeJson(name: string, data: any, parentId?: string) {
    const drive = await getDriveService();
    const existingId = await findFileOrFolder(name, parentId, false);
    
    const media = {
        mimeType: 'application/json',
        body: JSON.stringify(data, null, 4)
    };

    if (existingId) {
        await drive.files.update({
            fileId: existingId,
            media: media
        });
        return existingId;
    } else {
        const fileMetadata: any = { name };
        if (parentId) fileMetadata.parents = [parentId];
        const res = await drive.files.create({
            requestBody: fileMetadata,
            media: media,
            fields: 'id'
        });
        return res.data.id!;
    }
}
