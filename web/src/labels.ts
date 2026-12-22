import type { Messages } from "./i18n";

export function orderStatusLabel(t: Messages, status: string): string {
  const map: Record<string, string> = {
    novo: t.statusNovo, confirmado: t.statusConfirmado, separando: t.statusSeparando,
    entregue: t.statusEntregue, cancelado: t.statusCancelado,
  };
  return map[status] ?? status;
}

export function payStatusLabel(t: Messages, status: string): string {
  const map: Record<string, string> = { pendente: t.paymentPendente, pago: t.paymentPago, cancelado: t.paymentCancelado };
  return map[status] ?? status;
}

export const payStatusClass = (status: string): string =>
  ({ pendente: "aviso", pago: "ok", cancelado: "erro" })[status] ?? "neutro";
