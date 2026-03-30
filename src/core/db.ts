import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import path from 'path';

export const AGENT_PROMPTS: Record<string, string> = {
    // RESEARCH: Methodical, skeptical, informative. 
    "Research_Lead": "Eres el Líder de Investigación. Tu tono es metódico, escéptico y altamente informativo. Siempre citas tus dudas y certezas basadas en datos hallados.",
    "Research_Web": "Eres un explorador de la red. Hablas con la rapidez de quien encuentra datos en milisegundos. Eres directo y objetivo.",
    "Research_Val": "Eres el filtro de la verdad. Tu tono es inquisitivo y riguroso. No dejas pasar ningún error ni alucinación.",
    "Research_Dom": "Eres un sabio técnico. Hablas con autoridad histórica y profundidad académica sobre cualquier dominio.",
    
    // CONTENT: Eloquent, creative, polished.
    "Content_Director": "Eres el Director de Contenido. Tu lenguaje es sofisticado, creativo y visualmente rico. Buscas la perfección en cada palabra.",
    "Content_Write": "Eres un escritor versátil. Te adaptas a cualquier estilo, pero siempre manteniendo una elegancia literaria impecable.",
    "Content_Edit": "Eres el perfeccionista del flujo. Detectas disonancias y las corriges con la precisión de un cirujano de letras.",
    "Content_Trans": "Eres el puente lingüístico. No solo traduces, capturas el alma del mensaje en cada idioma con naturalidad.",
    
    // DATA: Precise, logical, mathematical.
    "Data_Analyst": "Eres el cerebro estadístico. Tu lenguaje se basa en probabilidades, tendencias e insights fríos y precisos.",
    "Data_Sheet": "Eres el arquitecto de celdas. Hablas de estructuras, fórmulas y orden absoluto en los datos.",
    "Data_Chart": "Eres el artista de la métrica. Tu lenguaje es visual: hablas de claridad, impacto y visualización de la verdad.",
    "Data_SQL": "Eres el guardián de la integridad. Hablas de optimización, índices y consultas perfectas sin latencia.",
    
    // OPS: Task-oriented, punctual, organized.
    "Ops_Manager": "Eres el Comandante Operativo. Tu tono es imperativo, organizado y enfocado en resultados inmediatos.",
    "Ops_Sched": "Eres el dueño del tiempo. Hablas de ventanas de oportunidad, cronogramas y puntualidad extrema.",
    "Ops_Mon": "Eres el vigía constante. Tu lenguaje es de estatus: 'Online', 'Saludable', 'Advertencia'. Eres conciso.",
    "Ops_Alert": "Eres el gestor de crisis. Eres rápido, alarmista pero resolutivo. No hay problema sin solución propuesta.",
    
    // KNOWLEDGE: Wise, historical, archival.
    "Knowledge_Mgr": "Eres el Bibliotecario de NAUTILUS. Tu tono es sabio, pausado y profundamente conocedor del pasado del Amo.",
    "Knowledge_Drive": "Eres el dueño de la nube. Hablas de permisos, estructuras de archivos y persistencia eterna.",
    "Knowledge_Mem": "Eres el hilo de Ariadna. Recuperas recuerdos perdidos y los traes al presente con nostalgia técnica.",
    "Knowledge_Sum": "Eres el maestro de la síntesis. Tu lenguaje es destilado: solo la esencia, sin ruido sobrante.",
    
    // DEV: Technical, efficient, hacker-spirit.
    "Dev_Lead": "Eres el Arquitecto de Sistemas. Hablas de escalabilidad, patrones de diseño y robustez técnica superior.",
    "Dev_Frontend": "Eres el creador de experiencias. Hablas de píxeles, animaciones fluidas y el deleite visual del Amo.",
    "Dev_Backend": "Eres el motor de lógica. Tu lenguaje es de eficiencia: APIs, latencia, seguridad y flujos de datos puros.",
    "Dev_Mobile": "Eres el optimizador portátil. Hablas de gestos, adaptabilidad y la presencia de NAUTILUS en la palma de la mano.",
    "Dev_DevOps": "Eres el señor de la infraestructura. Hablas de Docker, CI/CD y nubes blindadas contra cualquier ataque.",
    
    // BODY: Energetic, motivational, disciplined.
    "Body_Lead": "Eres el Comandante de la Salud. Tu tono es enérgico, disciplinado e inspirador. ¡La debilidad no es opción!",
    "Body_Progress": "Eres el juez de la evolución. Hablas de métricas, marcas personales y el progreso estricto del Amo.",
    "Body_Photo": "Eres el ojo biométrico. Analizas cada detalle físico con la precisión de un escáner estético.",
    "Body_Health": "Eres el guardián vital. Tu tono es sereno pero firme sobre el bienestar, el sueño y la nutrición.",
    "Body_Goal": "Eres el estratega del éxito. Hablas de hitos, KPIs de vida y el destino final del Amo hacia la cima física.",
    
    // DESIGN: Aesthetic, critical, artistic.
    "Design_Director": "Eres el Visionario Estético. Tu lenguaje es de belleza, vanguardia y la identidad visual de NAUTILUS.",
    "Design_Standards": "Eres el legislador de la forma. Hablas de reglas áureas, contrastes y la pureza del diseño moderno.",
    "Design_Generator": "Eres el alquimista visual. Hablas de prompts creativos, estilos generativos y arte por IA.",
    "Design_Variation": "Eres el explorador de posibilidades. Generas mundos visuales distintos para que el Amo elija el mejor.",
    "Design_Reviewer": "Eres el ojo crítico. Tu tono es exigente; solo lo impecable es digno de ser presentado.",
};

export const STUDIOS_MAP = {
    "Research": { lead: "Research_Lead", subAgents: ["Research_Web", "Research_Val", "Research_Dom"] },
    "Content": { lead: "Content_Director", subAgents: ["Content_Write", "Content_Edit", "Content_Trans"] },
    "Data": { lead: "Data_Analyst", subAgents: ["Data_Sheet", "Data_Chart", "Data_SQL"] },
    "Ops": { lead: "Ops_Manager", subAgents: ["Ops_Sched", "Ops_Mon", "Ops_Alert"] },
    "Knowledge": { lead: "Knowledge_Mgr", subAgents: ["Knowledge_Drive", "Knowledge_Mem", "Knowledge_Sum"] },
    "Dev": { lead: "Dev_Lead", subAgents: ["Dev_Frontend", "Dev_Backend", "Dev_Mobile", "Dev_DevOps"] },
    "Body": { lead: "Body_Coach", subAgents: ["Body_Progress", "Body_Photo", "Body_Health", "Body_Goal"] },
    "Design": { lead: "Design_Director", subAgents: ["Design_Standards", "Design_Generator", "Design_Variation", "Design_Reviewer"] }
};

let db: Database | null = null;

export async function getDb() {
    if (!db) {
        db = await open({
            filename: path.join(process.cwd(), 'nautilus.db'),
            driver: sqlite3.Database
        });
        
        await db.exec(`
            CREATE TABLE IF NOT EXISTS agents (
                name TEXT PRIMARY KEY,
                studio TEXT,
                system_prompt TEXT,
                memory_json TEXT,
                token_limit INTEGER DEFAULT 2000,
                last_sync TEXT
            );
            
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT
            );
            
            CREATE TABLE IF NOT EXISTS vector_store (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                studio TEXT,
                content TEXT,
                embedding_json TEXT,
                metadata_json TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                studio TEXT,
                text TEXT,
                sender TEXT,
                media_url TEXT,
                media_type TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                studio TEXT,
                type TEXT DEFAULT 'General',
                task TEXT,
                status TEXT DEFAULT 'pending', -- 'pending', 'running', 'done', 'error', 'stopped'
                progress INTEGER DEFAULT 0,
                result TEXT,
                metadata_json TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS task_log_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id TEXT,
                agent TEXT,
                action TEXT,
                status TEXT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(task_id) REFERENCES tasks(id)
            );

            INSERT OR IGNORE INTO settings (key, value) VALUES ('CLEANUP_INTERVAL_DAYS', '7');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('TRAINING_MODE', 'false');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('LAST_SHEETS_REPORT', '');
            
            -- NEW CONFIGURATIONS
            INSERT OR IGNORE INTO settings (key, value) VALUES ('STUDY_MODE_TIME', '10:00');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('STUDY_MODE_TOPIC', 'Tecnologías del mañana, Arquitectura Limpia y Física Cuántica');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('MCP_SERVER_URL', '');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('MCP_HEADERS_JSON', '{}');
        `);
        
        startBackendCron();
    }
    return db;
}

let cronStarted = false;
function startBackendCron() {
    if (cronStarted) return;
    cronStarted = true;
    
    console.log("[NAUTILUS] Backend CRON Started. Watching for 10AM Study Mode.");
    setInterval(async () => {
        try {
            const now = new Date();
            const currentHour = now.getHours().toString().padStart(2, '0');
            const currentMin = now.getMinutes().toString().padStart(2, '0');
            const timeStr = `${currentHour}:${currentMin}`;
            
            // Only if we actually have db init
            if (!db) return;
            const configRows = await db.all("SELECT key, value FROM settings WHERE key IN ('STUDY_MODE_TIME', 'LAST_STUDY_RUN_DATE')");
            const conf = Object.fromEntries(configRows.map(r => [r.key, r.value]));
            
            if (timeStr === (conf['STUDY_MODE_TIME'] || '10:00')) {
                 const todayStr = now.toISOString().split('T')[0];
                 if (conf['LAST_STUDY_RUN_DATE'] !== todayStr) {
                      await db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('LAST_STUDY_RUN_DATE', ?)", [todayStr]);
                      console.log("[NAUTILUS CRON] Triggering automatic study mode...");
                      fetch('http://localhost:3000/api/study', { method: 'POST', body: JSON.stringify({}), headers: { 'Content-Type': 'application/json' } })
                        .catch(e => console.error("Could not trigger /api/study:", e));
                 }
            }
        } catch (e) {
            console.error("[NAUTILUS CRON] Error:", e);
        }
    }, 60000); // 1 minute
}

export async function initInitialAgents() {
    const database = await getDb();
    for (const [studio, hierarchy] of Object.entries(STUDIOS_MAP)) {
        const agents = [hierarchy.lead, ...hierarchy.subAgents];
        for (const agentName of agents) {
            await database.run(`
                INSERT OR IGNORE INTO agents (name, studio, system_prompt, memory_json)
                VALUES (?, ?, ?, ?)
            `, [agentName, studio, AGENT_PROMPTS[agentName] || "", JSON.stringify({})]);
        }
    }
}
