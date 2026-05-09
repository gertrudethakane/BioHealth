import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const response = await fetch(`${PYTHON_SERVER}/api/auth/users/${id}`, {
      method:  "DELETE",
      headers: authHeaders(request),
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Failed to connect to the server." }, { status: 502 });
  }
}
