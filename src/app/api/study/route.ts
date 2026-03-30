import { NextResponse } from 'next/server';
import { getDb, STUDIOS_MAP } from '@/core/db';
import { processStudyTask } from '@/core/executor';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY no encontrada.' }, { status: 500 });
    }

    const db = await getDb();
    const settingsRows = await db.all('SELECT * FROM settings');
    const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));
    
    const topic = settings['STUDY_MODE_TOPIC'] || 'Temas Avanzados';
    const studios = Object.keys(STUDIOS_MAP);

    // Launch a study task for every studio (Parallel Execution)
    for (const studio of studios) {
      const taskId = `study_${studio}_${Date.now()}`;
      await db.run(
        'INSERT INTO tasks (id, studio, type, task, status, progress, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [taskId, studio, 'Proceso de estudio', `Estudio Automático 10 AM: ${topic}`, 'running', 10, JSON.stringify({ isAutoMode: true })]
      );
      processStudyTask(taskId, studio, `Inicia tu estudio diario sobre: ${topic}`, topic, settings, apiKey);
    }

    return NextResponse.json({ success: true, message: 'Estudios de 1H iniciados en todos los agentes.' });

  } catch (error: any) {
    console.error("Study API Error:", error);
    return NextResponse.json({ error: error.message || 'Error interno al lanzar estudios.' }, { status: 500 });
  }
}
