import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    const response = await fetch(`${PYTHON_SERVER}/api/patient/${id}/treatment`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(request) },
      body:    JSON.stringify(body),
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Failed to connect to the server." }, { status: 502 });
  }
}
