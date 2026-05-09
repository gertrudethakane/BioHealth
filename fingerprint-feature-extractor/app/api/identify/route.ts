import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const image    = formData.get("image");

    if (!image) {
      return NextResponse.json({ error: "One image is required (image)" }, { status: 400 });
    }

    const proxyForm = new FormData();
    proxyForm.append("image", image);

    const response = await fetch(`${PYTHON_SERVER}/api/identify`, {
      method:  "POST",
      headers: authHeaders(request),
      body:    proxyForm,
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Identify proxy error:", error);
    return NextResponse.json(
      { error: "Failed to connect to the fingerprint server. Make sure the Python server is running on port 5000." },
      { status: 502 }
    );
  }
}
