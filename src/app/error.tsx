"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Alert, Button } from "@/components/ui";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="p-6 md:p-10 max-w-2xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <AlertTriangle className="text-destructive" size={22} /> Something went wrong
      </h1>
      <Alert variant="error" title="This page could not be loaded" role="alert">
        {error.message || "An unexpected error occurred."}
        {error.digest ? <div className="mt-1 text-xs opacity-80">Reference: {error.digest}</div> : null}
      </Alert>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/"><Button variant="secondary">Back to dashboard</Button></Link>
      </div>
    </div>
  );
}
