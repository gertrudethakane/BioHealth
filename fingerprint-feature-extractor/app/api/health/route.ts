import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER } from "@/lib/flask";

export async function GET(_request: NextRequest) {
  try {
    const response = await fetch(`${PYTHON_SERVER}/api/health`);
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { status: "offline", error: "Python server is not running. Start it with: python scripts/server.py" },
      { status: 503 }
    );
  }
}
