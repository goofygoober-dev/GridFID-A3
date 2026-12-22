// Who is signed in, and whether the Claude features are switched on.
export function onRequestGet({ env, data }) {
  return Response.json({ email: data.email || null, claude: Boolean(env.ANTHROPIC_API_KEY) });
}
