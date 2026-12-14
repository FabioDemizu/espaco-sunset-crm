import { useEffect, useState } from 'react';
import { FileDown, Loader2, MessageCircle } from 'lucide-react';
import { canShareFile, downloadFile, sendContractWhatsapp, type ContractFile } from '../lib/contractPdf';
import { Field, Input, TextArea } from './ui';

/**
 * Prepara o PDF ao abrir (no iPhone o envio precisa acontecer logo no clique) e manda pelo WhatsApp.
 * Serve para o contrato e para o orçamento.
 */
export default function SendPdfWhatsapp({ build, phone: phone0, message, onDone, onSent }: {
  build: () => Promise<ContractFile>; phone: string; message: string; onDone: (msg?: string) => void; onSent?: () => void;
}) {
  const [phone, setPhone] = useState(phone0);
  const [text, setText] = useState(message);
  const [file, setFile] = useState<ContractFile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    build().then((f) => { if (alive) setFile(f); }).catch((e) => setErr((e as Error).message));
    return () => { alive = false; };
  }, [build]);
  const direct = file ? canShareFile(file) : false;

  const go = async () => {
    if (!file) return;
    const r = await sendContractWhatsapp(file, text, phone);
    if (r === 'cancelled') return;
    onSent?.();
    onDone(r === 'shared' ? 'PDF compartilhado.' : 'PDF baixado e WhatsApp aberto: arraste o arquivo baixado para a conversa (ou use o clipe 📎) e envie.');
  };

  return (
    <div className="space-y-3">
      <Field label="WhatsApp do cliente"><Input value={phone} placeholder="(19) 99999-9999" onChange={(e) => setPhone(e.target.value)} /></Field>
      <Field label="Mensagem"><TextArea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <p className="rounded-md bg-soft px-3 py-2 text-xs text-muted">
        {!file ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparando o PDF…</span>
          : direct ? <>No celular: toque em <b>Enviar</b>, escolha o <b>WhatsApp</b> e o contato. O PDF vai anexado com a mensagem.</>
          : <>No computador o WhatsApp não aceita anexo automático: ao clicar em <b>Enviar</b>, o PDF é baixado e a conversa{phone ? ' do cliente' : ''} abre com a mensagem pronta. Depois é só arrastar o arquivo para a conversa.</>}
      </p>
      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-outline" disabled={!file} onClick={() => file && downloadFile(file)}><FileDown className="h-4 w-4" /> Só baixar</button>
        <button className="btn-primary" disabled={!file} onClick={go}><MessageCircle className="h-4 w-4" /> Enviar</button>
      </div>
    </div>
  );
}
