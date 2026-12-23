import React, { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { MAIL_ACTION } from "@/lib/inboxMailConfig";

export default function MailAttachments({ files, onChange, disabled }) {
  const input = useRef(null);
  const [error, setError] = useState("");

  function select(event) {
    const next = [...files, ...event.target.files];
    event.target.value = "";
    if (next.length > 5 || next.reduce((sum, f) => sum + f.size, 0) > 5 * 1024 * 1024) {
      return setError("Selection unchanged. Choose up to 5 files totaling 5 MB or less.");
    }
    if (next.some(f => !f.size || f.name.length > 180 || /[\\/\x00-\x1f\x7f]/.test(f.name))) {
      return setError("Selection unchanged. Choose nonempty files with simple names up to 180 characters.");
    }
    setError("");
    onChange(next);
  }

  return <div className="min-w-0 space-y-2">
    <input ref={input} hidden type="file" multiple disabled={disabled} onChange={select} aria-label="Choose files" />
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={disabled} className={MAIL_ACTION} onClick={() => input.current.click()}>
        <Paperclip size={15} />Attach files
      </button>
      <span className="text-xs text-muted-foreground">5 files, 5 MB total</span>
    </div>
    {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
    {!!files.length && <ul className="space-y-1" aria-label="Attached files">
      {files.map((file, index) => <li key={index} className="flex min-w-0 items-center gap-2 rounded-md bg-background px-3 text-sm">
        <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
        <span className="text-xs text-muted-foreground">{Math.ceil(file.size / 1024)} KB</span>
        <button type="button" disabled={disabled} aria-label={"Remove " + file.name} className={MAIL_ACTION}
          onClick={() => { setError(""); onChange(files.filter((_, i) => i !== index)); }}><X size={14} /></button>
      </li>)}
    </ul>}
    {!!files.length && <p className="text-xs text-muted-foreground">Files stay on this device until sent. Drafts save text only.</p>}
  </div>;
}
