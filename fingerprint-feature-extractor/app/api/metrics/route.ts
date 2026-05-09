import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function GET(request: NextRequest) {
  try {
    const response = await fetch(`${PYTHON_SERVER}/api/metrics`, {
      headers: authHeaders(request),
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { error: "Could not reach the Python server to fetch metrics." },
      { status: 503 }
    );
  }
}
