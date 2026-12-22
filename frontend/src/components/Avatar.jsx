import { useState } from 'react';

/**
 * Avatar reutilizável.
 * - Se houver `src` válido (URL não-vazia), mostra a imagem.
 * - Se a imagem falhar ao carregar (erro de rede/permissão), faz fallback automático.
 * - Sem `src`: mostra a inicial colorida do nome.
 *
 * Cor de fallback alinhada à paleta ativa da aplicação.
 */
export default function Avatar({ src, name = '', role, size = 40, className = '', ring = false }) {
  const [errored, setErrored] = useState(false);
  const initial = (name || '?').charAt(0).toUpperCase();
  const colorClass = 'bg-brand-600';

  const ringClass = ring ? 'ring-2 ring-[var(--app-surface)]' : '';
  const sizePx = { width: size, height: size, fontSize: Math.round(size * 0.42) };

  // Considera "válido" se for string não-vazia e não-erro
  const hasImage = !!src && typeof src === 'string' && src.length > 0 && !errored;

  if (hasImage) {
    return (
      <img
        src={src}
        alt={name}
        style={sizePx}
        className={`rounded-full object-cover shrink-0 ${ringClass} ${className}`}
        onError={() => setErrored(true)}
      />
    );
  }

  return (
    <div
      style={sizePx}
      className={`rounded-full text-white font-bold flex items-center justify-center shrink-0 ${colorClass} ${ringClass} ${className}`}
    >
      {initial}
    </div>
  );
}