import React from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function FirstCheckInWelcome({ open, onBegin, onDismiss }) {
  return <Dialog open={open} onOpenChange={next => { if (!next) onDismiss(); }}>
    <DialogContent className="max-w-md bg-card">
      <DialogHeader>
        <DialogTitle>How are you feeling today?</DialogTitle>
        <DialogDescription>
          Record your clarity, energy, stress and sleep in four ratings. You can compare
          them with your own check-ins as the week goes on.
        </DialogDescription>
      </DialogHeader>
      <button onClick={onBegin} className="mt-3 rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">
        Start a check-in
      </button>
      <button onClick={onDismiss} className="py-2 text-sm text-muted-foreground hover:text-foreground">Maybe later</button>
    </DialogContent>
  </Dialog>;
}
