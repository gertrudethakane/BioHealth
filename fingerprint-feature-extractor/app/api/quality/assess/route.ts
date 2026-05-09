import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER } from "@/lib/flask";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const image = formData.get("image");

    if (!image) {
      return NextResponse.json(
        { error: "No image provided" },
        { status: 400 }
      );
    }

    const threshold = request.nextUrl.searchParams.get("threshold") || "30";

    const proxyForm = new FormData();
    proxyForm.append("image", image);

    const response = await fetch(
      `${PYTHON_SERVER}/api/quality/assess?threshold=${threshold}`,
      {
        method: "POST",
        body: proxyForm,
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      try {
        const errorData = JSON.parse(errorText);
        return NextResponse.json(errorData, { status: response.status });
      } catch {
        return NextResponse.json(
          { error: "Quality assessment failed" },
          { status: response.status }
        );
      }
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Quality assess proxy error:", error);
    return NextResponse.json(
      {
        error: "Failed to assess image quality. Make sure the Python server is running.",
      },
      { status: 502 }
    );
  }
}
