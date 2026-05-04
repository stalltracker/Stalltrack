import { useState, useEffect } from 'react';

let toastFn = null;

export function toast(message, type = 'success') {
  toastFn?.(message, type);
}

export function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    toastFn = (message, type) => {
      const id = Date.now();
      setToasts(prev => [...prev, { id, message, type }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
    };
    return () => { toastFn = null; };
  }, []);

  return (
    <div className="fixed top-4 inset-x-4 max-w-md mx-auto z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map(({ id, message, type }) => (
        <div
          key={id}
          className={`px-4 py-3 rounded-xl shadow-lg text-white text-sm font-medium
            ${type === 'success' ? 'bg-green-600' : type === 'error' ? 'bg-red-600' : 'bg-gray-800'}`}
        >
          {message}
        </div>
      ))}
    </div>
  );
}
