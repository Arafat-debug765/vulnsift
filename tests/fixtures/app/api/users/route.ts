// @ts-nocheck
// Deliberately vulnerable. See ../../../express.js for the annotation format.

// ruleid: missing-auth-check-in-api-route
export async function GET(req: Request): Promise<Response> {
  // This comment mentions auth() and must not silence the rule.
  const id = new URL(req.url).searchParams.get('id');
  // checked by auth() elsewhere
  // ruleid: idor-direct-id-query
  return Response.json(await prisma.user.findUnique({ where: { id } }));
}

// ruleid: missing-auth-check-in-api-route
export const POST = async (req: Request) => {
  const { url } = await req.json();
  // ruleid: fetch-with-user-input
  const res = await fetch(url);
  return new Response(await res.text());
};

export async function PUT(req: Request, { params }: Ctx): Promise<Response> {
  const session = await auth();
  const { id } = await params;
  // ruleid: idor-direct-id-query
  await supabase.from('notes').update({ a: 1 }).eq('id', id);
  await prisma.note.update({ where: { id, userId: session.user.id }, data: {} });
  await fetch('https://api.example.com/ping');
  return Response.json({ ok: true });
}

// ruleid: client-side-env-secret
export const key = process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY;
