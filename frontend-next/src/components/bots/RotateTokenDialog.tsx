"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function RotateTokenDialog({
  onSubmit,
  isPending,
}: {
  onSubmit: (token: string) => Promise<unknown> | void;
  isPending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");

  const handleSave = async () => {
    const trimmed = token.trim();
    if (!trimmed || isPending) return;
    try {
      await onSubmit(trimmed);
      setToken("");
      setOpen(false);
    } catch {
      // Keep dialog open so user can inspect the error toast and retry.
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <KeyRound className="size-4 mr-2" />
          Rotate token
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rotate Telegram token</DialogTitle>
          <DialogDescription>
            The new BotFather token is sent to the backend once, encrypted, and never displayed after rotation.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Paste new BotFather token"
            type="password"
          />
          <Button onClick={() => void handleSave()} disabled={isPending || !token.trim()}>
            {isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : null}
            Save new token
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
