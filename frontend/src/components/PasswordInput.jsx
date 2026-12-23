import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({ className = 'input', ...props }) {
  const [visible, setVisible] = useState(false);
  return <div className="relative w-full">
    <input {...props} type={visible ? 'text' : 'password'} className={`${className} pr-10`}/>
    <button
      type="button"
      aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
      aria-pressed={visible}
      title={visible ? 'Ocultar senha' : 'Mostrar senha'}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => setVisible((current) => !current)}
      className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-lg text-slate-500 transition hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:text-slate-100"
    >
      {visible ? <EyeOff size={17} aria-hidden="true"/> : <Eye size={17} aria-hidden="true"/>}
    </button>
  </div>;
}
