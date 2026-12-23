import { redactServer } from "../../../../server/redact";

export const dynamic = "force-dynamic";

const handle = (request: Request) => redactServer().api.fetch(request);

export { handle as DELETE, handle as GET, handle as POST };
