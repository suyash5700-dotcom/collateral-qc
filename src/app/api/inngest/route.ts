import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { runCheck } from "@/inngest/run-check";

// Each pipeline step is one invocation; a deep check step can take several minutes.
export const maxDuration = 800;

export const { GET, POST, PUT } = serve({ client: inngest, functions: [runCheck] });
