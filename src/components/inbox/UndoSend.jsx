import React, { useLayoutEffect, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { MAIL_PRIMARY } from "@/lib/inboxMailConfig";

// No delivery request or mailbox write occurs during the grace period.
export function useUndoSend(scope) {
  const pending = useRef(null);
  const [seconds, setSeconds] = useState(0);

  function finish(proceed) {
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    clearInterval(job.interval);
    clearTimeout(job.timeout);
    setSeconds(0);
    job.resolve(proceed);
  }

  useLayoutEffect(() => () => finish(false), [scope]);

  function waitForSend() {
    if (pending.current) return Promise.resolve(false);
    setSeconds(5);
    return new Promise(resolve => {
      const deadline = performance.now() + 5000;
      pending.current = {
        resolve,
        interval: setInterval(() => setSeconds(Math.max(1, Math.ceil((deadline - performance.now()) / 1000))), 250),
        timeout: setTimeout(() => finish(true), 5000),
      };
    });
  }

  return { seconds, waitForSend, undo: () => finish(false) };
}

export function UndoSend({ seconds, undo }) {
  return <div className="flex flex-wrap items-center gap-3">
    <span role="status" className="text-sm text-muted-foreground">Sending in {seconds}s</span>
    <button autoFocus type="button" onClick={undo} className={MAIL_PRIMARY}>
      <Undo2 size={15} />Undo send
    </button>
  </div>;
}
