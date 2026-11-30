import { q1 } from "@/lib/db";
import { currentGuest } from "@/lib/auth";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentGuest())) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const row = await q1<{ photo_b64: string | null }>(
    "select photo_b64 from guests where id = $1 and removed_at is null",
    [id],
  );
  if (!row?.photo_b64) return new Response(null, { status: 404 });
  return new Response(Buffer.from(row.photo_b64, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}
