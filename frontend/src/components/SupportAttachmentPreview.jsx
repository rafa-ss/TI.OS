import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Image as ImageIcon, Minus, Plus, RotateCcw, X, ZoomIn } from 'lucide-react';

export default function SupportAttachmentPreview({ file, endpoint, client }) {
  const [imageUrl, setImageUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const isImage = String(file?.mimeType || '').startsWith('image/');
  const sizeLabel = file?.size ? `${Math.max(1, Math.round(file.size / 1024))} KB` : 'Arquivo';

  useEffect(() => {
    if (!isImage) return undefined;
    let active = true;
    let objectUrl = '';
    const controller = new AbortController();
    client.get(endpoint, { responseType: 'blob', signal: controller.signal })
      .then(({ data }) => {
        if (active) { objectUrl = URL.createObjectURL(data); setImageUrl(objectUrl); }
      })
      .catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [client, endpoint, isImage]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setLightboxOpen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  async function openFile(event) {
    event?.preventDefault?.();
    const preview = window.open('about:blank', '_blank');
    if (!preview) { setFailed(true); return; }
    preview.document.title = 'Carregando anexo…';
    try {
      const { data } = await client.get(endpoint, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      preview.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch {
      preview.close();
      setFailed(true);
    }
  }

  return <>
    {isImage ? imageUrl ? (
      <button type="button" onClick={() => { setZoom(1); setLightboxOpen(true); }} className="group relative mt-3 block max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left dark:border-slate-700" aria-label={`Ampliar imagem ${file.name}`}>
        <img src={imageUrl} alt={file.name || 'Imagem anexada à conversa'} className="max-h-60 max-w-full object-contain sm:max-w-[300px]" />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"><ZoomIn size={13}/> Ampliar</span>
      </button>
    ) : (
      <button type="button" onClick={openFile} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        <ImageIcon size={15}/>{failed ? 'Abrir imagem' : 'Carregando imagem…'} · {file.name}
      </button>
    ) : (
      <button type="button" onClick={openFile} className="mt-3 flex max-w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"><FileText size={17}/></span>
        <span className="min-w-0"><b className="block truncate text-xs text-slate-800 dark:text-slate-100">{file.name}</b><small className="text-[10px] text-slate-500">{sizeLabel} · Abrir prévia</small></span>
      </button>
    )}
    {lightboxOpen && imageUrl && createPortal(
      <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/90 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label={`Imagem ampliada: ${file.name}`}>
        <button type="button" onClick={() => setLightboxOpen(false)} className="absolute inset-0 cursor-zoom-out" aria-label="Fechar imagem ampliada" />
        <div className="relative z-10 flex max-h-full max-w-full flex-col items-center gap-3" onClick={(event) => event.stopPropagation()}>
          <div className="flex w-full items-center justify-between gap-3 text-white"><p className="max-w-[65vw] truncate text-xs font-semibold sm:text-sm">{file.name}</p><div className="flex shrink-0 items-center gap-1"><button type="button" onClick={() => setZoom((value) => Math.max(.5, value - .25))} aria-label="Diminuir zoom" className="rounded-lg bg-white/10 p-2 hover:bg-white/20"><Minus size={17}/></button><button type="button" onClick={() => setZoom(1)} aria-label="Restaurar zoom" className="rounded-lg bg-white/10 p-2 hover:bg-white/20"><RotateCcw size={16}/></button><button type="button" onClick={() => setZoom((value) => Math.min(3, value + .25))} aria-label="Ampliar zoom" className="rounded-lg bg-white/10 p-2 hover:bg-white/20"><Plus size={17}/></button><button type="button" onClick={() => setLightboxOpen(false)} aria-label="Fechar" className="ml-1 rounded-lg bg-white/10 p-2 hover:bg-white/20"><X size={18}/></button></div></div>
          <div className="max-h-[82vh] max-w-[95vw] overflow-auto rounded-lg">
            <img src={imageUrl} alt={file.name || 'Imagem anexada à conversa'} style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }} className="max-h-[82vh] max-w-[95vw] object-contain transition-transform duration-150" />
          </div>
          <span className="text-[10px] text-white/70">Zoom {Math.round(zoom * 100)}%</span>
        </div>
      </div>,
      document.body,
    )}
  </>;
}
