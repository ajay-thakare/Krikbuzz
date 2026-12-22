import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/server/http/errors";
import { signup, signupSchema } from "@/server/auth/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const input = signupSchema.parse(await readJson(req));
    return NextResponse.json(await signup(input), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}