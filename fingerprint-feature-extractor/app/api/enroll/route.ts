import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER, authHeaders } from "@/lib/flask";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    const personId = formData.get("person_id");
    const name     = formData.get("name");
    const image    = formData.get("image");

    if (!personId || !name) {
      return NextResponse.json({ error: "person_id and name are required" }, { status: 400 });
    }
    if (!image || !(image instanceof File)) {
      return NextResponse.json({ error: "Image required" }, { status: 400 });
    }

    const proxyForm = new FormData();
    proxyForm.append("image", image);
    proxyForm.append("person_id", personId.toString());
    proxyForm.append("name", name.toString());

    const fields = ["date_of_birth", "gender", "national_id", "phone", "email", "address"];
    for (const field of fields) {
      const val = formData.get(field);
      if (val) proxyForm.append(field, val.toString());
    }

    const response = await fetch(`${PYTHON_SERVER}/api/enroll`, {
      method:  "POST",
      headers: authHeaders(request),
      body:    proxyForm,
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Enroll proxy error:", error);
    return NextResponse.json(
      { error: "Failed to connect to the fingerprint server. Make sure the Python server is running on port 5000." },
      { status: 502 }
    );
  }
}
