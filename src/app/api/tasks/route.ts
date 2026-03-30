import { NextResponse } from 'next/server';
import { getDb } from '@/core/db';

export async function GET() {
  try {
    const db = await getDb();
    const tasks = await db.all('SELECT * FROM tasks ORDER BY created_at DESC LIMIT 20');
    return NextResponse.json({ tasks });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // Global STOP - kills all running tasks
  try {
    const db = await getDb();
    await db.run("UPDATE tasks SET status = 'stopped' WHERE status = 'running'");
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
