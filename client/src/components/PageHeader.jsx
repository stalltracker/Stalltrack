import { useNavigate } from 'react-router-dom';

export default function PageHeader({ title, backTo, action }) {
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-gray-100 px-4 py-3.5 flex items-center gap-3">
      {backTo !== undefined && backTo !== null && (
        <button
          onClick={() => navigate(backTo)}
          className="w-8 h-8 flex items-center justify-center rounded-xl bg-gray-100 active:bg-gray-200 transition-colors -ml-1"
        >
          <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      )}
      <h1 className="flex-1 text-lg font-bold text-gray-900 tracking-tight">{title}</h1>
      {action}
    </header>
  );
}
