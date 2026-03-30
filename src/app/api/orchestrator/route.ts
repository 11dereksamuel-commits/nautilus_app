import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getDb, STUDIOS_MAP } from '@/core/db';
import { estimateTokenCount } from '@/shared/utils/tokenCounter';
import { processMissionTask, processMCPTask, processStudyTask, processGeneralTask } from '@/core/executor';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY no encontrada.' }, { status: 500 });
    }

    const { studio: _fallbackStudio, text, media } = await req.json();
    const db = await getDb();
    
    // 1. Fetch settings
    const settingsRows = await db.all('SELECT * FROM settings');
    const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));
    
    const tokenThreshold = parseInt(settings['COMPLEX_TOKEN_THRESHOLD'] || '2000', 10);
    const genAI = new GoogleGenerativeAI(apiKey);
    const studioList = Object.keys(STUDIOS_MAP).join(", ");
    
    // 2. Initial Orchestration: Route and categorize using Gemini JSON output
    let routedStudio = _fallbackStudio;
    let taskType = 'General';
    let objective = '';
    
    try {
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const prompt = `Eres el Orquestador DSPP Inteligente.
ESTUDIOS DISPONIBLES: ${studioList}
INPUT DEL USUARIO: ${text}

CLASIFICA EL INPUT RETORNANDO ÚNICAMENTE UN JSON CON ESTA ESTRUCTURA EXACTA:
{
  "studio": "ID_DEL_ESTUDIO" (El más apropiado para la tarea),
  "taskType": "General" | "Mision" | "Conexión con tercero" | "Proceso de estudio" | "Automatizacion Workspace",
  "objective": "Objetivo de la tarea (si aplica, sino cadena vacía)",
  "needsClarification": true | false (Solo true si es Misión/Estudio y el objetivo no está claro o faltan pasos lógicos),
  "clarificationQuestions": ["Pregunta 1...", "Pregunta 2..."] (Solo si necesitas más detalles)
}
Nota para taskType "Automatizacion Workspace": Úsalo SIEMPRE que el usuario pida leer correos, acceder al calendario, drive, sheets o Google Workspace en general.`;
      const result = await model.generateContent(prompt);
      let resText = result.response.text()?.trim() || "";
      
      // Limpiar markdown json si existe
      resText = resText.replace(/```json/g, '').replace(/```/g, '');
      const parsed = JSON.parse(resText);
      
      if (parsed.studio && parsed.studio in STUDIOS_MAP) routedStudio = parsed.studio;
      if (parsed.taskType) taskType = parsed.taskType;
      
      // If clarification is needed, send it directly to the user
      if (parsed.needsClarification && parsed.clarificationQuestions?.length > 0) {
        return NextResponse.json({ 
          directResponse: `Amo, para procesar adecuadamente la misión, ¿podría aclarar lo siguiente?\n\n- ${parsed.clarificationQuestions.join('\n- ')}` 
        });
      }
      
      objective = parsed.objective || text;

    } catch (routeErr) {
      console.error("Router fallback (JSON parse failed/Invalid):", routeErr);
      taskType = 'General';
      objective = text;
    }

    // 3. Create Background Task
    const taskId = `task_${Date.now()}`;
    await db.run(
      'INSERT INTO tasks (id, studio, type, task, status, progress, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [taskId, routedStudio, taskType, objective?.substring(0, 100) || "Proceso", 'running', 10, JSON.stringify({ originalInput: text })]
    );

    // 4. Start Autonomous Loop (Background - No await)
    switch(taskType) {
        case 'Mision':
            processMissionTask(taskId, routedStudio, text, objective, settings, apiKey);
            break;
        case 'Conexión con tercero':
            processMCPTask(taskId, routedStudio, text, settings, apiKey);
            break;
        case 'Automatizacion Workspace':
            const { processWorkspaceTask } = await import('@/core/executor');
            processWorkspaceTask(taskId, routedStudio, text, objective, settings, apiKey);
            break;
        case 'Proceso de estudio':
            processStudyTask(taskId, routedStudio, text, settings['STUDY_MODE_TOPIC'] || objective, settings, apiKey);
            break;
        default:
            processGeneralTask(taskId, routedStudio, text, media || [], settings, apiKey);
            break;
    }

    return NextResponse.json({ 
      taskId,
      meta: { routedStudio, taskType, isComplex: estimateTokenCount(text || "", 4) > tokenThreshold } 
    });

  } catch (error: any) {
    console.error("Orchestrator API Error:", error);
    return NextResponse.json({ error: error.message || 'Internal Error' }, { status: 500 });
  }
}
