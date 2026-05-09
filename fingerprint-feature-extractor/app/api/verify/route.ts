import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const image1   = formData.get("image1");
    const image2   = formData.get("image2");

    if (!image1 || !image2) {
      return NextResponse.json({ error: "Two images are required (image1, image2)" }, { status: 400 });
    }

    const proxyForm = new FormData();
    proxyForm.append("image1", image1);
    proxyForm.append("image2", image2);

    const response = await fetch(`${PYTHON_SERVER}/api/verify`, {
      method:  "POST",
      headers: authHeaders(request),
      body:    proxyForm,
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Verify proxy error:", error);
    return NextResponse.json({ error: "Failed to connect to the fingerprint server." }, { status: 502 });
  }
}
