import Link from "next/link";
import { Button } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="p-6 md:p-10 max-w-2xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-sm text-muted-foreground">That page doesn&apos;t exist. The lead may also have expired after the 24-hour session cleanup.</p>
      <div className="flex gap-2">
        <Link href="/"><Button>Dashboard</Button></Link>
        <Link href="/leads"><Button variant="secondary">View leads</Button></Link>
      </div>
    </div>
  );
}
