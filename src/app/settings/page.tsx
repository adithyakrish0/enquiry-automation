"use client";

import { useState, useEffect } from "react";
import { Card, Button, Input } from "@/components/ui";

export default function SettingsPage() {
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setName(localStorage.getItem("counsellor_name") ?? "");
  }, []);

  function save() {
    localStorage.setItem("counsellor_name", name);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="p-6 md:p-8 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card className="p-5 space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground">Counsellor name (used in replies)</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={save}>Save</Button>
          {saved && <span className="text-xs text-green-600">Saved</span>}
        </div>
      </Card>
      <Card className="p-5 space-y-2">
        <h2 className="font-semibold">About</h2>
        <p className="text-sm text-muted-foreground">Northstar Overseas Education — Student Enquiry Automation. Data is scoped to your browser session and cleared after 24h. Demo leads are read-only.</p>
      </Card>
    </div>
  );
}