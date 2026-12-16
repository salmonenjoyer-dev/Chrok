import { useEffect, useRef, useState } from 'react';
import { authService } from '../../../services/authService';
import { useAuthCopy } from '../copy';

interface GoogleDialogProps {
  open: boolean;
  onClose: () => void;
}

/** The "Continue with Google" dialog. Until OAuth exists it reports that. */
export function GoogleDialog({ open, onClose }: GoogleDialogProps) {
  const copy = useAuthCopy();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!open) {
      if (dialog.open) dialog.close();
      return undefined;
    }
    setDone(false);
    if (!dialog.open) dialog.showModal();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    authService.signInWithGoogle().then(() => {
      timer = setTimeout(() => !cancelled && setDone(true), 1050);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open]);

  return (
    <dialog
      className="google-dialog"
      id="googleDialog"
      ref={dialogRef}
      aria-labelledby="googleTitle"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <button className="dialog-close" type="button" aria-label={copy.google.close} onClick={onClose}>
        ×
      </button>
      <span className="google-orbit" aria-hidden="true">
        <b>G</b>
      </span>
      <span className="screen-kicker">{copy.google.kicker}</span>
      <h2 id="googleTitle">{done ? copy.google.required : copy.google.connecting}</h2>
      <p hidden={done}>{copy.google.preparing}</p>
      <div className="dialog-progress" aria-hidden="true" hidden={done}>
        <span />
      </div>
      <div className="dialog-result" hidden={!done}>
        <strong>{copy.google.notConnected}</strong>
        <span>{copy.google.notConnectedSub}</span>
        <button className="button primary" type="button" onClick={onClose}>
          {copy.google.return}
        </button>
      </div>
    </dialog>
  );
}
