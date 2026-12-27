// The states a list of saved records can be in, and the small pieces the record forms share.
import { useState } from 'react';
import Modal from './Modal.jsx';
import { Bi, BiLines, Message } from './Bilingual.jsx';
import { IconTrash } from './icons.jsx';

// "Loading customers…"
export function LoadingState({ noun }) {
  return (
    <div className="state-card" role="status">
      <span className="spinner" aria-hidden="true" />
      <p><BiLines en={`Loading ${noun.en}…`} ar={`جارٍ تحميل ${noun.ar}…`} /></p>
    </div>
  );
}

// it could not be loaded, and why, with a way to try again
export function ErrorState({ noun, error, onRetry }) {
  return (
    <div className="state-card" role="alert">
      <strong><BiLines en={`We couldn't load your ${noun.en}.`} ar={`تعذر تحميل ${noun.ar}.`} /></strong>
      {error?.message && <p className="state-detail"><Message text={error.message} /></p>}
      <button type="button" onClick={onRetry}><Bi en="Try again" ar="إعادة المحاولة" /></button>
    </div>
  );
}

// nothing saved yet: a prompt to add the first one (or, for someone who cannot add, a plain note)
export function EmptyState({ title, hint, action }) {
  return (
    <div className="state-card">
      <strong><BiLines {...title} /></strong>
      <p className="state-detail"><BiLines {...hint} /></p>
      {action}
    </div>
  );
}

// what is wrong with one field, shown right under it
export function FieldError({ text, id }) {
  return text ? (
    <small className="field-error" id={id} role="alert"><Message text={text} /></small>
  ) : null;
}

// Asks before deleting for good. onConfirm returns a promise; if it is refused, the reason shows here.
export function ConfirmDelete({ title, titleAr, name, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} titleAr={titleAr} onClose={busy ? () => {} : onClose}>
      <p className="confirm-name" dir="auto">{name}</p>
      <p className="confirm-text">
        <BiLines en="This removes it for good and can't be undone." ar="سيتم حذفه نهائيًا ولا يمكن التراجع عن ذلك." />
      </p>
      {error && <div className="error" role="alert"><Message text={error} /></div>}
      <div className="item-form-actions confirm-actions">
        <button type="button" className="cancel" disabled={busy} onClick={onClose}><Bi en="Cancel" ar="إلغاء" /></button>
        <button type="button" className="delete-confirm" disabled={busy} onClick={confirm}>
          <IconTrash /> <Bi en="Delete" ar="حذف" />
        </button>
      </div>
    </Modal>
  );
}

