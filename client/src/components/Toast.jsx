import { createContext, useCallback, useContext, useState } from 'react';
import { Bi } from './Bilingual.jsx';
import { IconCheck } from './icons.jsx';

const ToastContext = createContext(null);

// const toast = useToast(); toast({ en, ar }), or with info: true when nothing was done
export const useToast = () => useContext(ToastContext);

// Shows one short message in the corner. Its CSS animation brings it in, holds it and takes it out.
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((message) => setToast({ ...message, key: Date.now() }), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-area" role="status">
        {toast && (
          <div
            key={toast.key}
            className={`toast${toast.info ? ' info' : ''}`}
            onClick={() => setToast(null)}
            onAnimationEnd={() => setToast(null)}
          >
            <span className="toast-icon">{toast.info ? 'i' : <IconCheck />}</span>
            <Bi en={toast.en} ar={toast.ar} />
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
