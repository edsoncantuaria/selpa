<script setup lang="ts">
import { onMounted, ref } from "vue";
import { Mail, Send } from "lucide-vue-next";
import { api, money, providerName, type NotifyFn, type Order, type ReceiptInfo, type StoreInfo } from "../api";
import { localeTag, type Locale, type Messages } from "../i18n";
import { orderStatusLabel, payStatusClass, payStatusLabel } from "../labels";
import UiModal from "./UiModal.vue";

const props = defineProps<{ t: Messages; locale: Locale; store: StoreInfo; notify: NotifyFn; order: Order }>();
const emit = defineEmits<{ close: [] }>();
const receipt = ref<ReceiptInfo | null>(null);
const receiptLoading = ref(true);
const receiptError = ref("");
const receiptTo = ref("");
const receiptSending = ref(false);
const receiptNotice = ref("");
const fmt = (cents: number): string => money(cents, props.store.currency, localeTag[props.locale]);
const fmtDateTime = (iso: string): string => new Date(iso).toLocaleString(localeTag[props.locale]);

onMounted(async () => {
  try {
    const data = await api<{ receipt: ReceiptInfo }>(`/api/orders/${props.order.id}/receipt?locale=${props.locale}`);
    receipt.value = data.receipt;
  } catch (err) {
    receiptError.value = err instanceof Error ? err.message : "";
  }
  receiptLoading.value = false;
});
async function copyReceipt(): Promise<void> {
  if (!receipt.value) return;
  try {
    await navigator.clipboard.writeText(receipt.value.text);
    props.notify(props.t.copied);
  } catch {
    receiptNotice.value = receipt.value.text;
  }
}
async function sendReceipt(): Promise<void> {
  receiptError.value = "";
  receiptNotice.value = "";
  receiptSending.value = true;
  try {
    const body: { locale: Locale; to?: string } = { locale: props.locale };
    if (receiptTo.value.trim()) body.to = receiptTo.value.trim();
    await api(`/api/orders/${props.order.id}/receipt/email`, { method: "POST", body: JSON.stringify(body) });
    receiptNotice.value = props.t.receiptSent;
    props.notify(props.t.receiptSent);
  } catch (err) {
    receiptError.value = err instanceof Error ? err.message : "";
  }
  receiptSending.value = false;
}
function printReceipt(): void {
  window.print();
}
</script>

<template>
  <UiModal :title="t.receiptTitle" :close-label="t.close" wide @close="emit('close')">
    <p v-if="receiptLoading" class="estado-vazio">{{ t.loading }}</p>
    <div v-if="receiptError" class="erro-box" role="alert">{{ receiptError }}</div>
    <div v-if="receiptNotice" class="ok-box" role="status">{{ receiptNotice }}</div>
    <template v-if="receipt">
      <div class="recibo-folha">
        <div class="recibo-cab">
          <div>
            <strong>{{ receipt.store.name }}</strong>
            <span>{{ receipt.code }} · {{ receipt.order.code }}</span>
          </div>
          <span class="selo neutro">{{ receipt.locale.toUpperCase() }}</span>
        </div>
        <dl class="recibo-meta">
          <div><dt>{{ t.customer }}</dt><dd>{{ receipt.order.customerName }}</dd></div>
          <div v-if="receipt.order.customerContact"><dt>{{ t.contact }}</dt><dd>{{ receipt.order.customerContact }}</dd></div>
          <div><dt>{{ t.statusTitle }}</dt><dd>{{ orderStatusLabel(t, receipt.order.status) }}</dd></div>
          <div><dt>{{ t.sourceTitle }}</dt><dd>{{ receipt.order.source === "mcp" ? t.sourceMcp : t.sourcePanel }}</dd></div>
        </dl>
        <ul class="recibo-itens">
          <li v-for="item in receipt.order.items" :key="item.sku">
            <span>{{ item.qty }}× {{ item.name }} <code>{{ item.sku }}</code></span>
            <span class="num">{{ fmt(item.subtotalCents) }}</span>
          </li>
        </ul>
        <div class="recibo-totais">
          <div><span>{{ t.total }}</span><strong class="num">{{ fmt(receipt.order.totalCents) }}</strong></div>
          <div><span>{{ t.paid }}</span><span class="num">{{ fmt(receipt.order.paidCents) }}</span></div>
          <div><span>{{ t.balance }}</span><span class="num">{{ fmt(receipt.order.balanceCents) }}</span></div>
        </div>
        <div class="recibo-pagtos">
          <h3>{{ t.paymentsTitle }}</h3>
          <p v-if="!receipt.payments.length" class="sub">{{ t.paymentsEmpty }}</p>
          <div v-for="payment in receipt.payments" :key="payment.id" class="ferramenta-linha">
            <span><strong>{{ providerName(payment.provider) }}</strong> · {{ payment.installments }}x <span class="itens-pedido">{{ fmtDateTime(payment.createdAt) }}</span></span>
            <span class="spacer" />
            <span class="num">{{ fmt(payment.amountCents) }}</span>
            <span class="selo" :class="payStatusClass(payment.status)">{{ payStatusLabel(t, payment.status) }}</span>
          </div>
        </div>
      </div>
      <div class="recibo-envio">
        <label class="campo">
          <span>{{ t.receiptSendTo }}</span>
          <input v-model="receiptTo" type="email" autocomplete="email" :placeholder="t.receiptSendTo" />
        </label>
        <p class="sub">{{ t.receiptSendHint }}</p>
      </div>
      <div class="modal-acoes recibo-acoes">
        <button type="button" class="btn btn-vazado" @click="copyReceipt">{{ t.receiptCopy }}</button>
        <button type="button" class="btn btn-vazado" @click="printReceipt">{{ t.receiptPrint }}</button>
        <span class="spacer" />
        <button type="button" class="btn btn-acao" :disabled="receiptSending" @click="sendReceipt">
          <Mail :size="14" aria-hidden="true" /> {{ t.receiptSend }}
          <Send :size="13" aria-hidden="true" />
        </button>
      </div>
    </template>
    <div v-if="!receipt && !receiptLoading" class="modal-acoes">
      <button type="button" class="btn btn-vazado" @click="emit('close')">{{ t.close }}</button>
    </div>
  </UiModal>
</template>
