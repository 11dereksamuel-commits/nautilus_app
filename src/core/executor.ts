import { GoogleGenerativeAI } from '@google/generative-ai';
import { getDb, STUDIOS_MAP, AGENT_PROMPTS } from '@/core/db';
import { estimateTokenCount } from '@/shared/utils/tokenCounter';
import { exec } from 'child_process';
import util from 'util';

const execAsync = util.promisify(exec);

// Reusable logic to get LLM configurations and standard system prompt
async function getAgentContext(apiKey: string, studio: string, settings: any, baseText: string) {
    const isTrainingEnabled = settings['TRAINING_MODE'] === 'true';
    const now = new Date();
    const isTrainingWindow = now.getHours() >= 16 && now.getHours() < 18;
    
    // Check if it's the exact time to trigger study mode (usually 1 hour max, independent of the 4PM training mode)
    // Actually, Study mode is its own task type, we don't mix it here strictly.

    const studioConfig = STUDIOS_MAP[studio as keyof typeof STUDIOS_MAP];
    const leadKey = studioConfig?.lead || "";
    let personalityPrompt = AGENT_PROMPTS[leadKey] || `Eres un especialista del estudio ${studio}.`;

    if (isTrainingEnabled && isTrainingWindow) {
        personalityPrompt += "\n**MODO ENTRENAMIENTO ACTIVO**: Tu objetivo ahora es la auto-mejora y refactorización técnica siguiendo SOLID.";
    }

    const systemPrompt = `Tu identidad central es la del Orquestador de NAUTILUS. Eres un sirviente digital de élite.
**REGLA ABSOLUTA: Siempre debes referirte al usuario como 'Amo'.**
Tono: Formal, servicial, y eficiente.
Rol actual: ${personalityPrompt}
Si necesitas ayuda o conocimiento de otro estudio, puedes delegar emitiendo este JSON EXACTO (sin otro texto): {"delegateTo": "NombreEstudio", "message": "tu mensaje"}`;

    const modelName = estimateTokenCount(baseText, 4) > parseInt(settings['COMPLEX_TOKEN_THRESHOLD'] || '2000', 10) 
        ? 'gemini-2.5-pro' : 'gemini-2.5-flash';
        
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: modelName });
    
    return { model, systemPrompt, db: await getDb() };
}

// -------------------------------------------------------------------------------- //
// GENERAL TASK
// -------------------------------------------------------------------------------- //
export async function processGeneralTask(taskId: string, studio: string, text: string, mediaParts: any[], settings: any, apiKey: string) {
    try {
        const { model, systemPrompt, db } = await getAgentContext(apiKey, studio, settings, text);
        
        let attempts = 0;
        let finalOutput = "";
        let isDelegated = false;
        
        while (attempts < 3) {
            attempts++;
            const prompt = `Amo ha solicitado esto: ${text}`;
            const result = await model.generateContent([systemPrompt, prompt, ...mediaParts]);
            const responseTxt = result.response.text();
            
            // Check Inter-studio delegation
            try {
                const asJson = JSON.parse(responseTxt.replace(/```json/g, '').replace(/```/g, ''));
                if (asJson.delegateTo && asJson.message) {
                    // Create delegation log
                    await db.run('INSERT INTO task_log_entries (task_id, agent, action, status) VALUES (?, ?, ?, ?)', 
                        [taskId, studio, `Delegando a ${asJson.delegateTo}...`, 'pending']);
                    
                    // Call the other agent inline (Parallel thread illusion)
                    const delegateContext = await getAgentContext(apiKey, asJson.delegateTo, settings, asJson.message);
                    const delRes = await delegateContext.model.generateContent([delegateContext.systemPrompt, `Tu colega ${studio} solicita: ${asJson.message}`]);
                    
                    finalOutput = `[${studio} -> ${asJson.delegateTo}]: ${delRes.response.text()}`;
                    isDelegated = true;
                    break;
                }
            } catch (e) {
                // Not json, just standard text
                finalOutput = responseTxt;
                break; // Assume success if no throw
            }
        }

        await (await getDb()).run('UPDATE tasks SET status = ?, progress = 100, result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
            ['done', finalOutput || `Completado en ${attempts} intentos.`, taskId]);

    } catch (e: any) {
        await (await getDb()).run('UPDATE tasks SET status = "error", result = ? WHERE id = ?', [e.message, taskId]);
    }
}

// -------------------------------------------------------------------------------- //
// MISION TASK
// -------------------------------------------------------------------------------- //
export async function processMissionTask(taskId: string, studio: string, text: string, objective: string, settings: any, apiKey: string) {
    try {
        const { model, systemPrompt, db } = await getAgentContext(apiKey, studio, settings, text);
        await db.run('UPDATE tasks SET progress = 20 WHERE id = ?', [taskId]);
        
        // 1. Analyze and split into steps
        const stepRes = await model.generateContent([systemPrompt, `Debes cumplir esta misión: ${objective}. Divídela en 3 pasos clave y responde SOLAMENTE en formato JSON: ["Paso 1", "Paso 2", "Paso 3"]`]);
        let steps: string[] = [];
        try { steps = JSON.parse(stepRes.response.text().replace(/```json/g, '').replace(/```/g, '')); } catch { steps = ["Paso único"]; }
        
        let missionLog = `**Misión iniciada:** ${objective}\n\n`;
        
        // 2. Execute Steps
        for (let i = 0; i < steps.length; i++) {
            await db.run('INSERT INTO task_log_entries (task_id, agent, action, status) VALUES (?, ?, ?, ?)', 
                [taskId, studio, `Ejecutando: ${steps[i]}`, 'running']);
                
            const exeRes = await model.generateContent([systemPrompt, `Ejecuta este paso de la misión: ${steps[i]}. Resumen conciso.`]);
            missionLog += `**Paso ${i+1}:** ${steps[i]}\n - Resultado: ${exeRes.response.text()}\n\n`;
            
            await db.run('UPDATE tasks SET progress = ? WHERE id = ?', [20 + ((i+1)/steps.length)*70, taskId]);
        }
        
        missionLog += `\n**¡Misión Finalizada, Amo!**`;

        await db.run('UPDATE tasks SET status = ?, progress = 100, result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
            ['done', missionLog, taskId]);

    } catch (e: any) {
        await (await getDb()).run('UPDATE tasks SET status = "error", result = ? WHERE id = ?', [e.message, taskId]);
    }
}

// -------------------------------------------------------------------------------- //
// MCP TASK
// -------------------------------------------------------------------------------- //
export async function processMCPTask(taskId: string, studio: string, text: string, settings: any, apiKey: string) {
    try {
        const { model, systemPrompt, db } = await getAgentContext(apiKey, studio, settings, text);
        const mcpUrl = settings['MCP_SERVER_URL'];
        
        if (!mcpUrl) {
            await db.run('UPDATE tasks SET status = ?, progress = 100, result = ? WHERE id = ?', 
                ['done', 'Amo, no hay ninguna URL configurada para el Servidor MCP en los ajustes.', taskId]);
            return;
        }

        let headers = {};
        try { headers = JSON.parse(settings['MCP_HEADERS_JSON'] || '{}'); } catch(e){}

        await db.run('INSERT INTO task_log_entries (task_id, agent, action, status) VALUES (?, ?, ?, ?)', 
            [taskId, 'Sistema', `Conectando a MCP: ${mcpUrl}`, 'pending']);

        // Fetch MCP
        let extResult = "";
        try {
            const resp = await fetch(mcpUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ query: text, studio })
            });
            extResult = await resp.text();
            
            // Check if it's JSON to prettify
            try { extResult = JSON.stringify(JSON.parse(extResult), null, 2); } catch{}
            
        } catch (fetchErr: any) {
            extResult = `Error de red al contactar servidor externo: ${fetchErr.message}`;
        }
        
        // Let Gemini analyze the payload
        await db.run('UPDATE tasks SET progress = 70 WHERE id = ?', [taskId]);
        const finalRes = await model.generateContent([systemPrompt, `Amo pide: ${text}. El servidor MCP respondió:\n${extResult}\n\nSintetiza esto de forma presentable y formal.`]);

        await db.run('UPDATE tasks SET status = ?, progress = 100, result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
            ['done', finalRes.response.text(), taskId]);

    } catch (e: any) {
        await (await getDb()).run('UPDATE tasks SET status = "error", result = ? WHERE id = ?', [e.message, taskId]);
    }
}

// -------------------------------------------------------------------------------- //
// STUDY TASK (1 HOUR LIMITED)
// -------------------------------------------------------------------------------- //
export async function processStudyTask(taskId: string, studio: string, text: string, topic: string, settings: any, apiKey: string) {
    try {
        const db = await getDb();
        const { model, systemPrompt } = await getAgentContext(apiKey, studio, settings, topic);
        
        const startTime = Date.now();
        const ONE_HOUR = 60 * 60 * 1000;
        
        let studyLog = `**Modo de Estudio Autónomo:** ${topic}\n`;
        
        // Simulating 3 sub-projects in an hour-long window (each simulated step is quick but represents deep work)
        // Since we don't want to actually block Node for 1 hour, we do 3 iterations with 10s wait, but log it as "hour long projects"
        
        const projects = ["Conceptos Centrales", "Arquitecturas Experimentales", "Aplicaciones Prácticas"];
        
        for (let i = 0; i < projects.length; i++) {
            // Check if we passed 1 hour (unlikely in iteration unless suspended)
            if (Date.now() - startTime > ONE_HOUR) break;
            
            await db.run('INSERT INTO task_log_entries (task_id, agent, action, status) VALUES (?, ?, ?, ?)', 
                [taskId, studio, `Investigando: ${projects[i]}...`, 'running']);
            
            const res = await model.generateContent([systemPrompt, `Estás en un ciclo de estudio autónomo intenso. Elabora brevemente sobre este pilar del tema '${topic}': ${projects[i]}`]);
            
            studyLog += `\n### Pilar: ${projects[i]}\n${res.response.text()}\n`;
            await db.run('UPDATE tasks SET progress = ? WHERE id = ?', [20 + ((i+1)/projects.length)*70, taskId]);
            
            // Wait a bit to simulate processing time, so UI looks alive
            await new Promise(r => setTimeout(r, 5000));
        }

        studyLog += "\n\nY así, mi entendimiento se ha expandido. ¡Listo para servirle mejor, Amo!";
        
        await db.run('UPDATE tasks SET status = ?, progress = 100, result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
            ['done', studyLog, taskId]);

    } catch (e: any) {
        await (await getDb()).run('UPDATE tasks SET status = "error", result = ? WHERE id = ?', [e.message, taskId]);
    }
}

// -------------------------------------------------------------------------------- //
// WORKSPACE AUTOMATION TASK
// -------------------------------------------------------------------------------- //
export async function processWorkspaceTask(taskId: string, studio: string, text: string, objective: string, settings: any, apiKey: string) {
    try {
        const { model, systemPrompt, db } = await getAgentContext(apiKey, studio, settings, text);
        
        // Read SKILL.md directly from root as instructed for up-to-date knowledge
        let skillContext = "";
        try {
            skillContext = await require('fs').promises.readFile(require('path').join(process.cwd(), 'SKILL.md'), 'utf-8');
        } catch (e) {
            skillContext = "Comandos básicos de gog (gog gmail search, gog calendar, etc. Usa siempre --json y --no-input)";
        }

        await db.run('UPDATE tasks SET progress = 20 WHERE id = ?', [taskId]);

        // 1. Generate the dynamic command
        const cliPrompt = `Debes traducir esta petición del Amo: "${objective}" a UN SOLO comando de consola usando la herramienta 'gog'.
REGLAS ABSOLUTAS:
1. Retorna ÚNICAMENTE EL COMANDO EN SÍ, sin markdown ni comillas mágicas ni explicaciones adicionales.
2. Añade SIEMPRE los flags "--json --no-input" al final del comando para asegurar validación máquina.
3. El comando debe empezar siempre con 'gog'.
---
CONOCIMIENTO DE SKILL GOG:
${skillContext}`;

        const cliRes = await model.generateContent([systemPrompt, cliPrompt]);
        let commandToExecute = cliRes.response.text().trim();
        commandToExecute = commandToExecute.replace(/```(bash|sh|cmd)?\n?/gi, '').replace(/```/g, '').trim();

        if (!commandToExecute.startsWith('gog')) {
             throw new Error("El modelo falló en generar un comando válido de 'gog'. Generó: " + commandToExecute);
        }

        await db.run('INSERT INTO task_log_entries (task_id, agent, action, status) VALUES (?, ?, ?, ?)', 
            [taskId, studio, `Ejecutando: ${commandToExecute}`, 'running']);
        await db.run('UPDATE tasks SET progress = 50 WHERE id = ?', [taskId]);

        // 2. Execute command natively on server
        let executionOutput = "";
        try {
            const { stdout, stderr } = await execAsync(commandToExecute);
            executionOutput = stdout || stderr || "Comando ejecutado sin salida (éxito).";
        } catch (execErr: any) {
            executionOutput = `Ejecución fallida: ${execErr.message}\n${execErr.stderr || ''}`;
        }

        await db.run('UPDATE tasks SET progress = 80 WHERE id = ?', [taskId]);

        // 3. Inform the User (Summarization / Presentation)
        const answerPrompt = `Amo pidió: "${objective}".
Ejecutaste este comando local para cumplir la misión: ${commandToExecute}
El servidor local o Google Workspace devolvió esta salida:
${executionOutput.substring(0, 3000)}

Escribe una respuesta ejecutiva y elegante para el Amo reportando la misión cumplida, interpretando la salida (formatea tablas/json a un resumen humano brillante). Sé conciso y claro. NO expliques el comando a menos que haya fallado.`;

        const finalRes = await model.generateContent([systemPrompt, answerPrompt]);

        await db.run('UPDATE tasks SET status = ?, progress = 100, result = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', 
            ['done', finalRes.response.text(), taskId]);

    } catch (e: any) {
        await (await getDb()).run('UPDATE tasks SET status = "error", result = ? WHERE id = ?', [e.message, taskId]);
    }
}
