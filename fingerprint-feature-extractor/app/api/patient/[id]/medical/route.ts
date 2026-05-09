import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders, hasRole } from "@/lib/flask";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const response = await fetch(`${PYTHON_SERVER}/api/patient/${id}/medical`, {
      headers: authHeaders(request),
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Failed to connect to the fingerprint server." }, { status: 502 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!hasRole(request, "nurse")) {
    return NextResponse.json({ error: "Insufficient permissions. Nurse or Admin role required." }, { status: 403 });
  }
  const { id } = await params;
  try {
    const body = await request.json();
    const response = await fetch(`${PYTHON_SERVER}/api/patient/${id}/medical`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(request) },
      body:    JSON.stringify(body),
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Failed to connect to the fingerprint server." }, { status: 502 });
  }
}
